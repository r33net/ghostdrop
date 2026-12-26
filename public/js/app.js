// ghostdrop user interface. Three views, chosen by the URL fragment:
//   (none)            send a secret, create a request or see their status
//                     (#send, #request and #status pick the tab)
//   #s/<id>/<key>     recipient of a one-time link
//   #r/<id>/<fp>      sender answering a request
//   #c/<id>/<fp>      second person joining a chat (#chat picks the tab)

import * as gd from './crypto.js';
import { api, ApiError } from './api.js';
import * as store from './store.js';
import { initSite } from './site.js';
import { t, plural, formatDuration, formatDate, formatNumber } from './i18n.js';

const $ = (id) => document.getElementById(id);
const ID_RE = /^[A-Za-z0-9_-]{22}$/;
const DEFAULT_TTL = 86400;

let ttlOptions = [3600, 86400, 604800];
let activeTab = 'send';
let reveal = null;            // { id, key, blob } while a one-time link is open
let answer = null;            // { id, fp, publicKey } while a request is being answered
let lastSend = null;          // { link, expires, mode, generated } for re-rendering after a language switch
let lastRequest = null;       // { link, expires, fp }
const statuses = new Map();   // request id -> pending | answered | gone | unknown
const opened = [];            // answers opened in this session: { entry, text, failed }
const sentStatuses = new Map(); // secret id -> { status: waiting | read | expired | gone | unknown, at }
const volatileSent = [];      // sent list for this page view when the browser blocks storage
const storageOk = store.available();
const CHAT_POLL_MS = 1000;
const CHAT_OFFLINE_LIMIT = 110; // seconds without the server before we give up; the server allows 120
let chat = null;              // the running chat, see startChat() and onJoinChat()
let chatEnded = null;         // reason key of the last ended chat, for a language switch
// Counts link openings (hash changes). A check that comes back after the next
// link was opened is stale and must not touch the page any more.
let navigation = 0;
const stale = (nav) => nav !== navigation;
// The page title without the "(2) " count of unread chat messages.
const baseTitle = () => document.title.replace(/^\(\d+\) /, '');

// ------------------------------------------------------------------ helpers

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) node.append(child);
  return node;
}

function pageUrl() {
  return location.origin + location.pathname;
}

class StorageFull extends Error {}

function describe(error) {
  if (error instanceof StorageFull) return t('error.storageFull');
  if (error instanceof gd.CryptoError) {
    if (error.code === 'empty') return t('error.empty');
    if (error.code === 'too-long') return t('error.tooLong', { max: formatNumber(gd.MAX_TEXT_BYTES) });
  }
  if (error instanceof ApiError) {
    if (error.code === 'network') return t('error.network');
    if (error.code === 'rate-limit') {
      const seconds = Math.max(60, Math.ceil((error.retryAfter || 3600) / 60) * 60);
      return t('error.rate', { minutes: formatDuration(seconds) });
    }
    return t('error.server', { code: error.code });
  }
  return t('error.server', { code: String((error && error.message) || error) });
}

function showMessage(node, text) {
  node.textContent = text;
  node.hidden = !text;
}

/** The server says for certain that the entry is gone. A 404 page of a proxy does not count. */
const isGone = (e) => e instanceof ApiError && e.status === 404 && e.code === 'gone';
/** The server does not know this chat or this seat any more. */
const isChatOver = (e) => isGone(e) || (e instanceof ApiError && e.status === 403 && e.code === 'token');

/** Fields that must not change while their text is on its way. */
async function frozen(ids, work) {
  for (const id of ids) $(id).readOnly = true;
  try {
    return await work();
  } finally {
    for (const id of ids) $(id).readOnly = false;
  }
}

async function busy(button, busyKey, work) {
  // A button with an icon keeps its text in a child with data-i18n.
  const label = button.dataset.i18n ? button : button.querySelector('[data-i18n]');
  button.disabled = true;
  label.textContent = t(busyKey);
  try {
    return await work();
  } finally {
    button.disabled = false;
    label.textContent = t(label.dataset.i18n);
  }
}

async function copyText(button, text) {
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    ok = false;
  }
  button.textContent = ok ? t('copied') : t('error.clipboard');
  setTimeout(() => {
    button.textContent = t(button.dataset.i18n || 'copy');
  }, ok ? 1500 : 4000);
}

function showView(name) {
  for (const view of ['home', 'reveal', 'answer', 'chat']) $(`view-${view}`).hidden = view !== name;
  // Leaving a running chat by this link would end it; "End" does that on purpose.
  $('back').hidden = name === 'home' || (name === 'chat' && chat !== null);
}

function setState(view, state) {
  for (const node of $(`view-${view}`).querySelectorAll(':scope > [data-state]')) {
    node.hidden = node.dataset.state !== state;
  }
  const heading = $(`view-${view}`).querySelector(`:scope > [data-state="${state}"] h1`);
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

function showError(view, message, retry) {
  const box = $(`view-${view}`).querySelector(':scope > [data-state="error"]');
  box.querySelector('.error-text').textContent = message;
  const button = box.querySelector('[data-retry]');
  button.hidden = !retry;
  button.onclick = retry || null;
  setState(view, 'error');
}

function renderCount(textarea, counter) {
  const bytes = gd.textByteLength(textarea.value);
  counter.textContent = bytes === 0 ? '' : t('count.bytes', {
    n: formatNumber(bytes), max: formatNumber(gd.MAX_TEXT_BYTES),
  });
  counter.classList.toggle('count-over', bytes > gd.MAX_TEXT_BYTES);
}

// Error line under a text field; the count line doubles as its place.
function fileMessage(textarea, text) {
  const counter = $(textarea.id.replace('-text', '-count'));
  counter.textContent = text;
  counter.classList.add('count-over');
}

// Reads a text file into the field. The file stays in the browser like any
// typed text; binary files are refused because the recipient gets text back.
async function loadTextFile(file, textarea) {
  if (file.size > gd.MAX_TEXT_BYTES) {
    fileMessage(textarea, t('file.tooBig', { n: formatNumber(file.size), max: formatNumber(gd.MAX_TEXT_BYTES) }));
    return;
  }
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    text = null;
  }
  if (text === null || text.includes('\0')) {
    fileMessage(textarea, t('file.notText'));
    return;
  }
  textarea.value = text.replace(/^\uFEFF/, '');
  renderCount(textarea, $(textarea.id.replace('-text', '-count')));
  textarea.focus();
}

function saveTextFile(text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = el('a', { href: url, download: t('file.name') });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderTtlSelects() {
  for (const id of ['send-ttl', 'request-ttl']) {
    const select = $(id);
    const current = Number(select.value) || DEFAULT_TTL;
    select.replaceChildren(...ttlOptions.map((seconds) => el('option', { value: String(seconds), text: formatDuration(seconds) })));
    select.value = String(ttlOptions.includes(current) ? current : ttlOptions[Math.min(1, ttlOptions.length - 1)]);
  }
}

// --------------------------------------------------------------------- home

function selectTab(name) {
  activeTab = name;
  for (const tab of ['send', 'request', 'chat', 'status']) {
    $(`tab-${tab}`).setAttribute('aria-selected', String(tab === name));
    $(`panel-${tab}`).hidden = tab !== name;
  }
  if (name === 'status') {
    refreshSent();
    refreshStatuses();
  }
  showFlow(name);
}

/**
 * The drawing under the tool follows the tab: one for sending, one for a
 * request, one for the chat. The status tab is a list of what happened, it
 * has no drawing.
 */
function showFlow(name) {
  const how = $('how');
  how.hidden = name === 'status';
  if (how.hidden) return;
  const prefix = { send: 'how', request: 'how.r', chat: 'how.c' }[name];
  for (const node of how.querySelectorAll('[data-flow]')) node.hidden = node.dataset.flow !== name;
  for (const part of ['title', 'sub']) {
    const node = how.querySelector(`[data-how="${part}"]`);
    node.dataset.i18n = `${prefix}.${part}`;
    node.textContent = t(node.dataset.i18n);
  }
  if (how.open) restartHow();
}

/** Shows the status tab, for example from the link under a fresh result. */
function gotoStatus() {
  selectTab('status');
  $('tab-status').focus({ preventScroll: true });
  $('tab-status').scrollIntoView({ block: 'nearest' });
}

/** "Nothing here yet" while both lists are empty; the count of answers waiting on the tab. */
function renderStatusTab() {
  const empty = sentEntries().length === 0 && store.requests.all().length === 0 && opened.length === 0;
  $('status-empty').hidden = !empty;
  const waiting = store.requests.all().filter((entry) => statuses.get(entry.id) === 'answered').length;
  $('status-count').textContent = String(waiting);
  $('status-count').hidden = waiting === 0;
  $('status-count').setAttribute('aria-label', plural('status.answers', waiting));
}

/**
 * The drawing under the tool sits in a closed <details>. Its CSS animation only
 * runs while it is open; opening starts it from the beginning.
 */
function restartHow() {
  const how = $('how');
  how.classList.remove('paused');
  $('how-pause').textContent = t('how.pause');
  for (const node of how.querySelectorAll('.flow svg *')) {
    for (const animation of node.getAnimations?.() ?? []) animation.currentTime = 0;
  }
}

function setupHowTo() {
  const how = $('how');
  how.addEventListener('toggle', () => { if (how.open) restartHow(); });
  $('how-replay').addEventListener('click', restartHow);
  $('how-pause').addEventListener('click', () => {
    const paused = how.classList.toggle('paused');
    $('how-pause').textContent = t(paused ? 'how.resume' : 'how.pause');
  });
}

function passwordMode() {
  return $('send-pw').value;
}

function renderPasswordMode() {
  const mode = passwordMode();
  $('send-password-field').hidden = mode !== 'own';
  $('send-password-hint').textContent = t({ auto: 'send.pwHintAuto', own: 'send.pwHintOwn', none: 'send.pwHintNone' }[mode]);
}

const shareData = {};          // what the "Share" buttons hand to the system share sheet

/**
 * Prepares the "Share" button under a link box. It opens the share sheet of
 * the device and is hidden where there is none. Only the link and a short
 * note are passed on, never a password: that has to travel by another route.
 */
function renderShare(prefix, link, subject, text) {
  shareData[prefix] = { title: subject, text, url: link };
  $(`${prefix}-share`).hidden = typeof navigator.share !== 'function';
}

function renderSendResult() {
  if (!lastSend) return;
  $('send-link').textContent = lastSend.link;
  $('send-password-out').textContent = lastSend.generated || '';
  $('send-password-box').hidden = !lastSend.generated;
  $('send-expires').textContent = t('expires', { date: formatDate(lastSend.expires) });
  for (const mode of ['auto', 'own', 'none']) $(`send-done-${mode}`).hidden = lastSend.mode !== mode;
  $('send-done-unsaved').hidden = !lastSend.unsaved;
  const text = t('share.sendText', { date: formatDate(lastSend.expires) });
  renderShare('send', lastSend.link, t('share.sendSubject'),
    lastSend.mode === 'none' ? text : `${text} ${t('share.sendPassword')}`);
}

// ------------------------------------------- sent secrets and read receipts

/** Entries the browser did not keep (storage full or blocked) come first. */
function sentEntries() {
  return [...volatileSent, ...(storageOk ? store.sent.all() : [])];
}

// Both lists are drawn anew every minute. What a person is doing there (a
// question on screen, a message about a failure) must survive that.
const asking = new Set();     // ids whose "really?" question is open
const failures = new Map();   // id -> what went wrong last

function forgetEntry(id) {
  asking.delete(id);
  failures.delete(id);
}

function renderSentEntry(entry) {
  const info = sentStatuses.get(entry.id) || { status: 'unknown' };
  const text = {
    waiting: () => t('sent.waiting', { date: formatDate(entry.expires) }),
    read: () => t('sent.read', { date: formatDate(info.at) }),
    revoked: () => t('sent.revoked', { date: formatDate(info.at) }),
    expired: () => t('sent.expired'),
    gone: () => t('sent.gone'),
    unknown: () => t('list.unknown'),
    // A status this version does not know (a newer server) must not throw and
    // break the whole list.
  }[info.status]?.() ?? t('list.unknown');
  const button = (key, quiet) => el('button', {
    type: 'button', class: quiet ? 'btn btn-quiet' : 'btn', 'data-i18n': key, text: t(key),
  });
  const actions = el('div', { class: 'item-actions' });
  const sentOn = t('sent.item', { date: formatDate(entry.created) });
  const item = el('li', { class: `item item-${info.status}` }, [
    el('p', { class: 'item-title', text: entry.label || sentOn }),
    ...(entry.label ? [el('p', { class: 'item-meta', text: sentOn })] : []),
    el('p', { class: 'item-status', text }),
    actions,
  ]);

  const remove = button('sent.remove', true);
  remove.addEventListener('click', () => {
    if (volatileSent.includes(entry)) volatileSent.splice(volatileSent.indexOf(entry), 1);
    else store.sent.remove(entry.id);
    forgetEntry(entry.id);
    sentStatuses.delete(entry.id);
    renderSent();
  });

  if (info.status !== 'waiting') {
    actions.append(remove);
    return item;
  }
  // An unread secret can still be deleted on the server. Two clicks, so a
  // slip does not destroy a link somebody is waiting for.
  const revoke = button('sent.revoke');
  const confirm = button('sent.revokeConfirm');
  const back = button('sent.revokeBack', true);
  const ask = el('p', { class: 'hint', 'data-i18n': 'sent.revokeAsk', text: t('sent.revokeAsk') });
  const failed = el('p', { class: 'notice notice-warn', 'data-i18n': 'sent.revokeFailed', text: t('sent.revokeFailed') });
  failed.hidden = !failures.has(entry.id);
  const step = (open) => {
    if (open) asking.add(entry.id);
    else asking.delete(entry.id);
    actions.replaceChildren(...(open ? [confirm, back] : [revoke, remove]));
    ask.hidden = !open;
  };
  revoke.addEventListener('click', () => step(true));
  back.addEventListener('click', () => step(false));
  confirm.addEventListener('click', async () => {
    failures.delete(entry.id);
    failed.hidden = true;
    try {
      await busy(confirm, 'sent.revoking', async () => {
        const result = await api.revokeSecret(entry.id, entry.token);
        sentStatuses.set(entry.id, { status: result.status, at: result.revoked_at ?? result.read_at });
      });
    } catch {
      failures.set(entry.id, true);
    }
    asking.delete(entry.id);
    renderSent();
  });
  item.insertBefore(ask, actions);
  item.append(failed);
  step(asking.has(entry.id));
  return item;
}

function renderSent() {
  const entries = sentEntries();
  $('sent-list-wrap').hidden = entries.length === 0;
  $('sent-list').replaceChildren(...entries.map(renderSentEntry));
  renderStatusTab();
}

async function refreshSent() {
  const settled = (id) => !['waiting', 'unknown', undefined].includes(sentStatuses.get(id)?.status);
  await Promise.all(sentEntries().map(async (entry) => {
    if (settled(entry.id)) return;
    let next;
    try {
      const receipt = await api.secretReceipt(entry.id, entry.token);
      next = { status: receipt.status, at: receipt.revoked_at ?? receipt.read_at };
    } catch (e) {
      next = { status: e instanceof ApiError && e.status === 403 && e.code === 'token' ? 'gone' : 'unknown' };
    }
    // Revoked while this check was on its way: its older answer must not win.
    if (!settled(entry.id)) sentStatuses.set(entry.id, next);
  }));
  renderSent();  planChecks();
}

async function onSend(event) {
  event.preventDefault();
  const error = $('send-error');
  showMessage(error, '');
  const text = $('send-text').value;
  const label = $('send-label').value.trim();
  const mode = passwordMode();
  const ttl = Number($('send-ttl').value);
  if (mode === 'own' && $('send-password').value === '') {
    showMessage(error, t('error.noPassword'));
    return;
  }
  const password = { auto: () => gd.generatePassword(), own: () => $('send-password').value, none: () => '' }[mode]();
  try {
    await frozen(['send-text', 'send-label', 'send-password'], () => busy($('send-submit'), 'send.busy', async () => {
      if (text.trim() === '') throw new gd.CryptoError('empty');
      const sealed = await gd.sealSecret(text, password);
      const receipt = gd.newReceipt();
      const { id, expires } = await api.createSecret(sealed.blob, ttl, receipt.tokenHash);
      const entry = { id, expires, token: receipt.token, created: Math.floor(Date.now() / 1000), label };
      let kept = false;
      if (storageOk) {
        try {
          store.sent.add(entry);
          kept = true;
        } catch { /* storage full: the receipt lives for this page view only */ }
      }
      if (!kept) volatileSent.unshift(entry);
      sentStatuses.set(id, { status: 'waiting' });
      lastSend = { link: `${pageUrl()}#s/${id}/${sealed.key}`, expires, mode, generated: mode === 'auto' ? password : null, unsaved: storageOk && !kept };
    }));
  } catch (e) {
    showMessage(error, describe(e));
    return;
  }
  $('send-text').value = '';
  $('send-label').value = '';
  $('send-note').open = false;
  $('send-password').value = '';
  renderCount($('send-text'), $('send-count'));
  renderSendResult();
  renderSent();
  $('send-form').hidden = true;
  $('send-result').hidden = false;
}

function renderRequestResult() {
  if (!lastRequest) return;
  $('request-link').textContent = lastRequest.link;
  $('request-expires').textContent = t('expires', { date: formatDate(lastRequest.expires) });
  $('request-fp').textContent = gd.formatFingerprint(lastRequest.fp);
  renderShare('request', lastRequest.link, t('share.requestSubject'),
    t('share.requestText', { date: formatDate(lastRequest.expires) }));
}

async function onRequest(event) {
  event.preventDefault();
  const error = $('request-error');
  showMessage(error, '');
  const label = $('request-label').value.trim();
  const ttl = Number($('request-ttl').value);
  try {
    await busy($('request-submit'), 'request.busy', async () => {
      const request = gd.newRequest();
      const { id, expires } = await api.createRequest(request.publicKey, request.tokenHash, ttl);
      try {
        store.requests.add({
          id, label, expires,
          created: Math.floor(Date.now() / 1000),
          secretKey: request.secretKey,
          token: request.token,
          fp: request.fingerprint,
        });
      } catch {
        // Without the private key nobody can open the answer: show no link, withdraw the request.
        await api.cancelRequest(id, request.token).catch(() => {});
        throw new StorageFull();
      }
      statuses.set(id, 'pending');
      lastRequest = { link: requestLink(id, request.fingerprint), expires, fp: request.fingerprint };
    });
  } catch (e) {
    showMessage(error, describe(e));
    return;
  }
  $('request-label').value = '';
  renderRequestResult();
  $('request-form').hidden = true;
  $('request-result').hidden = false;
  renderList();
}

function requestLink(id, fp) {
  return `${pageUrl()}#r/${id}/${fp}`;
}

// ------------------------------------------------------- list of requests

function entryTitle(entry) {
  return entry.label || t('list.unnamed', { date: formatDate(entry.created) });
}

function renderOpened(answer) {
  const { entry, text, failed } = answer;
  const item = el('li', { class: 'item' }, [el('p', { class: 'item-title', text: entryTitle(entry) })]);
  // The answer exists only in this page; hiding it removes it for good.
  const hide = el('button', { type: 'button', class: 'btn btn-quiet', 'data-i18n': 'list.hide', text: t('list.hide') });
  hide.addEventListener('click', () => {
    opened.splice(opened.indexOf(answer), 1);
    renderList();
  });
  if (failed) {
    item.append(el('p', { class: 'notice notice-warn', text: t('list.openFailed') }), el('div', { class: 'item-actions' }, [hide]));
    return item;
  }
  const copy = el('button', { type: 'button', class: 'btn', 'data-i18n': 'copy', text: t('copy') });
  copy.addEventListener('click', () => copyText(copy, text));
  const save = el('button', { type: 'button', class: 'btn btn-quiet', 'data-i18n': 'file.save', text: t('file.save') });
  save.addEventListener('click', () => saveTextFile(text));
  item.append(
    el('div', { class: 'drop drop-secret' }, [el('output', { class: 'mono', text }), el('div', { class: 'drop-buttons' }, [copy, save])]),
    el('p', { class: 'hint', text: t('list.opened') }),
    el('div', { class: 'item-actions' }, [hide]),
  );
  return item;
}

function renderEntry(entry) {
  // Only the server decides what is gone. A wrong clock on this device must
  // not offer to delete a key that is still needed.
  const status = statuses.get(entry.id) || 'unknown';
  const early = status === 'gone' && entry.expires > Date.now() / 1000;
  const statusText = status === 'pending'
    ? `${t('list.pending')}, ${t('list.expires', { date: formatDate(entry.expires) })}`
    : t(early ? 'list.goneEarly' : `list.${status}`);
  const actions = el('div', { class: 'item-actions' });

  if (status === 'answered') {
    const open = el('button', { type: 'button', class: 'btn btn-primary', 'data-i18n': 'list.open', text: t('list.open') });
    open.addEventListener('click', () => openAnswer(entry, open));
    actions.append(open);
  }
  if (status === 'pending' || status === 'unknown') {
    const copy = el('button', { type: 'button', class: 'btn', 'data-i18n': 'list.copyLink', text: t('list.copyLink') });
    copy.addEventListener('click', () => copyText(copy, requestLink(entry.id, entry.fp)));
    actions.append(copy);
  }
  const removeKey = status === 'gone' ? 'list.remove' : 'list.cancel';
  const remove = el('button', { type: 'button', class: 'btn btn-quiet', 'data-i18n': removeKey, text: t(removeKey) });
  const item = el('li', { class: `item item-${status}` }, [
    el('p', { class: 'item-title', text: entryTitle(entry) }),
    el('p', { class: 'item-status', text: statusText }),
    actions,
  ]);
  if (failures.has(entry.id)) item.append(el('p', { class: 'notice notice-warn', text: failures.get(entry.id) }));
  if (status === 'gone') {
    remove.addEventListener('click', () => removeEntry(entry, status, remove));
    actions.append(remove);
    return item;
  }
  // Withdrawing also deletes an answer that has arrived but is still unread,
  // perhaps since the last check. Two clicks, like revoking a secret.
  const ask = (open) => {
    if (open) asking.add(entry.id);
    else asking.delete(entry.id);
    renderList();
  };
  if (asking.has(entry.id)) {
    const confirm = el('button', { type: 'button', class: 'btn', 'data-i18n': 'list.cancelConfirm', text: t('list.cancelConfirm') });
    confirm.addEventListener('click', () => removeEntry(entry, status, confirm));
    const back = el('button', { type: 'button', class: 'btn btn-quiet', 'data-i18n': 'sent.revokeBack', text: t('sent.revokeBack') });
    back.addEventListener('click', () => ask(false));
    item.insertBefore(el('p', { class: 'hint', 'data-i18n': 'list.cancelAsk', text: t('list.cancelAsk') }), actions);
    actions.replaceChildren(confirm, back);
    return item;
  }
  remove.addEventListener('click', () => ask(true));
  actions.append(remove);
  return item;
}

function renderList() {
  const entries = store.requests.all();
  $('request-list-wrap').hidden = entries.length === 0 && opened.length === 0;
  $('request-list').replaceChildren(...opened.map(renderOpened), ...entries.map(renderEntry));
  renderStatusTab();
}

async function refreshStatuses() {
  await Promise.all(store.requests.all().filter((entry) => statuses.get(entry.id) !== 'gone').map(async (entry) => {
    try {
      const info = await api.getRequest(entry.id);
      statuses.set(entry.id, !info.exists ? 'gone' : info.answered ? 'answered' : 'pending');
    } catch {
      statuses.set(entry.id, 'unknown');
    }
  }));
  renderList();  planChecks();
}

async function openAnswer(entry, button) {
  failures.delete(entry.id);
  try {
    await busy(button, 'list.opening', async () => {
      const result = await api.collectAnswer(entry.id, entry.token);
      if (result.status !== 'answered') {
        statuses.set(entry.id, 'pending');
        return;
      }
      if (typeof result.blob !== 'string') throw new ApiError(200, 'bad-response');
      let text = null;
      try {
        text = await gd.openAnswer(result.blob, entry.secretKey);
      } catch { /* shown as failed below */ }
      // An answer that cannot be opened leaves the key here: the next check
      // shows whether the server still has the request.
      if (text === null) statuses.set(entry.id, 'unknown');
      else store.requests.remove(entry.id);
      opened.unshift({ entry, text, failed: text === null });
    });
  } catch (e) {
    statuses.set(entry.id, isGone(e) ? 'gone' : 'unknown');
    if (!isGone(e)) failures.set(entry.id, describe(e));
  }
  renderList();
}

async function removeEntry(entry, status, button) {
  button.disabled = true;
  if (status !== 'gone') {
    try {
      await api.cancelRequest(entry.id, entry.token);
    } catch (e) {
      if (!isGone(e)) {
        failures.set(entry.id, describe(e));
        asking.delete(entry.id);
        renderList();
        return;
      }
    }
  }
  store.requests.remove(entry.id);
  statuses.delete(entry.id);
  forgetEntry(entry.id);
  renderList();
}

// ------------------------------------------------- recipient of a one-time link

function validKey(key) {
  try {
    return gd.fromB64u(key).length === 32;
  } catch {
    return false;
  }
}

async function startReveal(id, key) {
  const nav = navigation;
  showView('reveal');
  if (!ID_RE.test(id || '') || !validKey(key || '')) {
    setState('reveal', 'badlink');
    return;
  }
  reveal = { id, key, blob: null };
  setState('reveal', 'checking');
  try {
    // Only asks whether the secret exists. Mail scanners and link previews
    // that load this page therefore do not use the link up.
    const { exists } = await api.secretStatus(id);
    if (stale(nav)) return;
    setState('reveal', exists ? 'ready' : 'gone');
  } catch (e) {
    if (stale(nav)) return;
    showError('reveal', describe(e), () => startReveal(id, key));
  }
}

function showSecret(text) {
  $('reveal-text').textContent = text;
  reveal = null;
  setState('reveal', 'shown');
}

async function onReveal() {
  const error = $('reveal-error');
  showMessage(error, '');
  const current = reveal;
  if (!current) return;
  try {
    await busy($('reveal-button'), 'reveal.busy', async () => {
      current.blob = (await api.takeSecret(current.id)).blob;
    });
  } catch (e) {
    if (reveal !== current) return;
    if (isGone(e)) setState('reveal', 'gone');
    else showMessage(error, describe(e));
    return;
  }
  holdReveal(current);
  try {
    if (gd.secretNeedsPassword(current.blob)) {
      setState('reveal', 'password');
      $('reveal-password').focus();
      return;
    }
    const text = await gd.openSecret(current.blob, current.key);
    holdReveal(current);
    showSecret(text);
  } catch {
    holdReveal(current);
    showError('reveal', t('reveal.undecryptable'), null);
  }
}

/**
 * Keeps a fetched secret on screen. It is off the server and exists only in
 * this page, so it goes before another link opened in the meantime. Bumping
 * navigation makes a running check for that other link stale.
 */
function holdReveal(current) {
  if (reveal !== current || $('view-reveal').hidden) {
    reveal = current;
    navigation += 1;
    showView('reveal');
  }
  // The key is in memory; take it out of the address bar and history.
  history.replaceState(null, '', location.pathname + location.search);
}

async function onRevealPassword(event) {
  event.preventDefault();
  const error = $('reveal-password-error');
  showMessage(error, '');
  const current = reveal;
  if (!current?.blob) return;
  const typed = $('reveal-password').value;
  try {
    const text = await busy($('reveal-password-submit'), 'reveal.decrypting', async () => {
      try {
        return await gd.openSecret(current.blob, current.key, typed);
      } catch (e) {
        // A pasted password often carries a stray space or line break.
        if (!(e instanceof gd.CryptoError && e.code === 'password') || typed === typed.trim()) throw e;
        return gd.openSecret(current.blob, current.key, typed.trim());
      }
    });
    holdReveal(current);
    $('reveal-password').value = '';
    showSecret(text);
  } catch (e) {
    holdReveal(current);
    if (e instanceof gd.CryptoError && e.code === 'password') {
      setState('reveal', 'password');
      showMessage(error, t('reveal.wrongPassword'));
      $('reveal-password').select();
    } else {
      showError('reveal', t('reveal.undecryptable'), null);
    }
  }
}

// --------------------------------------------------- sender answering a request

async function startAnswer(id, fp) {
  const nav = navigation;
  showView('answer');
  if (!ID_RE.test(id || '') || !ID_RE.test(fp || '')) {
    setState('answer', 'badlink');
    return;
  }
  setState('answer', 'checking');
  try {
    const info = await api.getRequest(id);
    if (stale(nav)) return;
    if (!info.exists) {
      setState('answer', 'gone');
      return;
    }
    if (info.answered) {
      setState('answer', 'answered');
      return;
    }
    let matches = false;
    try {
      matches = gd.fingerprint(gd.fromB64u(info.public_key)) === fp;
    } catch { /* treated as mismatch */ }
    if (!matches) {
      setState('answer', 'mismatch');
      return;
    }
    answer = { id, fp, publicKey: info.public_key };
    $('answer-fp').textContent = gd.formatFingerprint(fp);
    setState('answer', 'form');
  } catch (e) {
    if (stale(nav)) return;
    showError('answer', describe(e), () => startAnswer(id, fp));
  }
}

async function onAnswer(event) {
  event.preventDefault();
  const error = $('answer-error');
  showMessage(error, '');
  const text = $('answer-text').value;
  // Target and text are fixed now; the page may move to another link while this runs.
  const target = answer;
  if (!target) return;
  try {
    await frozen(['answer-text'], () => busy($('answer-submit'), 'answer.busy', async () => {
      if (text.trim() === '') throw new gd.CryptoError('empty');
      const blob = await gd.sealAnswer(text, target.publicKey, target.fp);
      await api.answerRequest(target.id, blob);
    }));
  } catch (e) {
    if (answer !== target) return;
    if (e instanceof ApiError && e.status === 409) setState('answer', 'answered');
    else if (isGone(e)) setState('answer', 'gone');
    else if (e instanceof gd.CryptoError && e.code === 'fingerprint') setState('answer', 'mismatch');
    else showMessage(error, describe(e));
    return;
  }
  if (answer !== target) return;
  $('answer-text').value = '';
  answer = null;
  setState('answer', 'done');
}


// --------------------------------------------------------------------- chat
//
// Both pages ask the server for news every second. The server keeps each
// message only until the other side has fetched it. Keys and messages live
// in this page only; closing it ends the chat.

function chatLink(id, fp) {
  return `${pageUrl()}#c/${id}/${fp}`;
}

function renderChatInvite() {
  if (!chat || chat.role !== 'a') return;
  $('chat-link').textContent = chat.link;
  $('chat-join-until').textContent = t('chat.joinUntil', { date: formatDate(chat.joinUntil) });
  renderShare('chat', chat.link, t('share.chatSubject'), t('share.chatText', { date: formatDate(chat.joinUntil) }));
}

function renderChatEnded() {
  if (chatEnded) $('chat-ended-text').textContent = t(`chat.reason.${chatEnded}`);
}

async function startChat() {
  const error = $('chat-start-error');
  showMessage(error, '');
  try {
    await busy($('chat-start'), 'chat.starting', async () => {
      const keys = gd.newChat();
      const { id, join_until: joinUntil } = await api.openChat(keys.publicKey, keys.commit, keys.tokenHash);
      chat = newChatState('a', id, keys);
      chat.joinUntil = joinUntil;
      chat.link = chatLink(id, keys.fingerprint);
    });
  } catch (e) {
    showMessage(error, describe(e));
    return;
  }
  chatEnded = null;
  showView('chat');
  renderChatInvite();
  setState('chat', 'invite');
  pollChat();
}

function newChatState(role, id, keys) {
  return {
    role, id, keys,
    token: keys.token,
    session: null,       // keys for messages, once both nonces are known
    ack: 0,              // last message number received
    confirmed: false,    // this side pressed "Code matches"
    peerConfirmed: false,
    waiting: [],         // messages that arrived before both confirmed
    timer: null,
    lastContact: Date.now(),
    sending: Promise.resolve(),
    outbox: [],          // messages the server has not confirmed yet, in order
    unread: 0,
    quietLeft: null,     // seconds until the server ends a quiet chat
    slowed: false,       // waiting out the limit of messages per minute
  };
}

async function startJoinChat(id, fp) {
  const nav = navigation;
  showView('chat');
  if (chat) return;
  if (!ID_RE.test(id || '') || !ID_RE.test(fp || '')) {
    setState('chat', 'badlink');
    return;
  }
  setState('chat', 'checking');
  try {
    const info = await api.getChat(id);
    if (stale(nav)) return;
    if (!info.exists) {
      setState('chat', 'gone');
      return;
    }
    if (info.joined) {
      setState('chat', 'taken');
      return;
    }
    let matches = false;
    try {
      matches = gd.fingerprint(gd.fromB64u(info.public_key)) === fp;
    } catch { /* treated as mismatch */ }
    if (!matches) {
      setState('chat', 'mismatch');
      return;
    }
    // Joining waits for a click: mail scanners and link previews that load
    // the page must not use the link up.
    $('chat-join').onclick = () => onJoinChat(id, fp, info);
    setState('chat', 'join');
  } catch (e) {
    if (stale(nav)) return;
    showError('chat', describe(e), () => startJoinChat(id, fp));
  }
}

// The join keys of the current link, kept so a retry after a lost confirmation
// reuses the same token instead of asking for a second, already-taken seat.
let joinKeys = null;

async function onJoinChat(id, fp, info) {
  const error = $('chat-join-error');
  showMessage(error, '');
  let keys;
  try {
    await busy($('chat-join'), 'chat.joining', async () => {
      if (!joinKeys || joinKeys.id !== id) joinKeys = { id, keys: gd.joinChat(info.public_key, info.commit, fp) };
      keys = joinKeys.keys;
      await api.joinChat(id, keys.cipherText, keys.nonce, keys.tokenHash);
    });
  } catch (e) {
    // A "joined" after our own attempt may be our first, confirmed join whose
    // reply was lost: if the chat accepts our token, the seat is ours.
    if (e instanceof ApiError && e.status === 409 && keys) {
      try {
        await api.pollChat(id, keys.token, 0);
      } catch {
        setState('chat', 'taken');
        return;
      }
      // Our token works: fall through and continue the session below.
    } else {
      if (isGone(e)) setState('chat', 'gone');
      else if (e instanceof gd.CryptoError && e.code === 'fingerprint') setState('chat', 'mismatch');
      else showMessage(error, describe(e));
      return;
    }
  }
  joinKeys = null;
  // The link is used up; take it out of the address bar and history.
  history.replaceState(null, '', location.pathname + location.search);
  chatEnded = null;
  chat = newChatState('b', id, keys);
  showView('chat');
  setState('chat', 'connecting');
  pollChat();
}

function pollChat() {
  if (!chat) return;
  clearTimeout(chat.timer);
  chat.timer = setTimeout(pollOnce, CHAT_POLL_MS);
}

async function pollOnce() {
  const current = chat;
  if (!current) return;
  let reply;
  try {
    reply = await api.pollChat(current.id, current.token, current.ack);
  } catch (e) {
    if (chat !== current) return;
    if (isChatOver(e)) {
      // The server ends a chat after ten quiet minutes; the last poll showed the clock.
      const quiet = current.quietLeft !== null && current.quietLeft <= 5;
      endChat(quiet ? 'quiet' : current.session ? 'peer' : (current.role === 'a' ? 'nojoin' : 'peer'), false);
      return;
    }
    if (e instanceof ApiError && e.code === 'chat-full') {
      endChat('full', true);
      return;
    }
    const offline = (Date.now() - current.lastContact) / 1000;
    if (offline > CHAT_OFFLINE_LIMIT) {
      endChat('offline', true);
      return;
    }
    $('chat-offline').hidden = false;
    pollChat();
    return;
  }
  if (chat !== current) return;
  current.lastContact = Date.now();
  $('chat-offline').hidden = true;
  showQuiet(current, reply.quiet_left);
  try {
    await handlePoll(current, reply);
  } catch (e) {
    if (chat !== current) return;
    if (e instanceof gd.CryptoError) {
      endChat(e.code === 'commit' ? 'mismatch' : 'broken', true);
      return;
    }
    // Server trouble while revealing: try again with the next poll.
  }
  if (chat === current) pollChat();
}

async function handlePoll(current, reply) {
  if (!current.session) {
    if (current.role === 'a' && reply.status === 'joined' && reply.ciphertext) {
      setState('chat', 'connecting');
      gd.acceptChat(current.keys, reply.ciphertext, reply.nonce);
      await api.revealChat(current.id, current.token, current.keys.nonce);
      if (chat !== current) return;
      const session = await gd.chatSession(current.keys);
      if (chat !== current) return;
      current.session = session;
      showVerify(current);
    } else if (current.role === 'b' && reply.nonce) {
      gd.revealChat(current.keys, reply.nonce);
      const session = await gd.chatSession(current.keys);
      if (chat !== current) return;
      current.session = session;
      showVerify(current);
    }
    if (!current.session) return;
  }
  for (const message of reply.messages || []) {
    if (message.seq <= current.session.received) continue;
    const opened = await gd.openChat(current.session, message.blob);
    if (chat !== current) return; // ended meanwhile: show nothing any more
    current.ack = opened.seq;
    if (opened.type === gd.CHAT_CONFIRM) {
      current.peerConfirmed = true;
    } else if (opened.type === gd.CHAT_TEXT) {
      if (current.confirmed && current.peerConfirmed) addChatMessage('peer', opened.text);
      else current.waiting.push(opened.text);
    }
  }
  maybeOpenChat(current);
}

/** In the last minute before the quiet time runs out, a countdown shows. */
function showQuiet(current, left) {
  current.quietLeft = Number.isInteger(left) ? left : null;
  const box = $('chat-quiet');
  const show = current.quietLeft !== null && current.quietLeft <= 60;
  box.hidden = !show;
  if (show) {
    const seconds = Math.max(0, current.quietLeft);
    box.textContent = t('chat.quiet', { time: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` });
  }
}

function showVerify(current) {
  current.keys = null;
  $('chat-code').textContent = current.session.code;
  $('chat-code-small').textContent = current.session.code;
  $('chat-verify-actions').hidden = false;
  $('chat-confirm-wait').hidden = true;
  setState('chat', 'verify');
}

async function onChatConfirm() {
  const current = chat;
  if (!current || !current.session || current.confirmed) return;
  current.confirmed = true;
  $('chat-verify-actions').hidden = true;
  $('chat-confirm-wait').hidden = false;
  try {
    await sendChatMessage(current, gd.CHAT_CONFIRM, '');
  } catch (e) {
    if (chat !== current) return;
    // Most often the other side has just said that the codes differ.
    endChat(isChatOver(e) ? 'peer' : 'offline', !isChatOver(e));
    return;
  }
  maybeOpenChat(current);
}

function maybeOpenChat(current) {
  if (chat !== current || !current.confirmed || !current.peerConfirmed || current.isOpen) return;
  current.isOpen = true;
  $('chat-log').replaceChildren();
  setState('chat', 'open');
  for (const text of current.waiting.splice(0)) addChatMessage('peer', text);
  $('chat-text').focus();
}

/**
 * Messages go out one after the other, so their numbers stay in order. A
 * message that could not be delivered keeps its number and stays in the
 * outbox: the next send first repeats everything before it, and nothing new
 * is encrypted until the server has it. Otherwise the server would wait for
 * the missing number and refuse everything after it.
 */
function sendChatMessage(current, type, text, item = null) {
  const own = { type, text, item, sealed: null };
  current.outbox.push(own);
  const job = current.sending.then(async () => {
    while (current.outbox.includes(own)) {
      const [next] = current.outbox;
      next.sealed ??= await gd.sealChat(current.session, next.type, next.text);
      await deliverChat(current, next.sealed);
      current.outbox.shift();
      markSent(next.item);
    }
  });
  current.sending = job.catch(() => {});
  return job;
}

function markSent(item) {
  if (!item) return;
  item.classList.remove('chat-pending', 'chat-failed');
  const meta = item.querySelector('.chat-meta');
  if (meta) meta.textContent = meta.textContent.replace(` · ${t('chat.failed')}`, '');
}

async function deliverChat(current, { seq, blob }) {
  // A lost reply is safe to repeat: the server knows the number already.
  for (let attempt = 0; ; attempt++) {
    try {
      await api.sendChat(current.id, current.token, seq, blob);
      return;
    } catch (e) {
      if (e instanceof ApiError && e.status === 429 && chat === current) {
        // Too many messages this minute: the server stored nothing, so the
        // same number goes out again once the minute is over.
        current.slowed = true;
        showMessage($('chat-error'), t('chat.slowDown'));
        await new Promise((resolve) => setTimeout(resolve, 1000 * Math.min(60, Math.max(2, e.retryAfter || 10))));
        if (chat !== current) throw e;
        current.slowed = false;
        showMessage($('chat-error'), '');
        continue;
      }
      // No connection or a server error: the message may or may not be
      // stored, a repeat with the same number is safe either way.
      const retry = e instanceof ApiError && (e.status === 0 || e.status >= 500);
      if (!retry || attempt >= 4) throw e;
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
}

// Links in messages are marked but not clickable: in a tool for secrets a
// click on a foreign link is the classic way into phishing. Copy and paste
// it if you trust it.
const URL_RE = /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g;

function chatBody(text) {
  const body = el('p', { class: 'chat-text' });
  let last = 0;
  for (const match of text.matchAll(URL_RE)) {
    body.append(text.slice(last, match.index));
    body.append(el('span', { class: 'chat-url', title: t('chat.linkHint'), text: match[0] }));
    last = match.index + match[0].length;
  }
  body.append(text.slice(last));
  return body;
}

function addChatMessage(from, text) {
  const time = new Date().toLocaleTimeString(document.documentElement.lang || undefined, { hour: '2-digit', minute: '2-digit' });
  const meta = el('span', { class: 'chat-meta' }, [`${t(from === 'me' ? 'chat.me' : 'chat.peer')} · ${time}`]);
  if (from === 'peer') {
    const copy = el('button', { type: 'button', class: 'chat-copy', 'data-i18n': 'copy', text: t('copy') });
    copy.addEventListener('click', () => copyText(copy, text));
    meta.append(' · ', copy);
  }
  const item = el('li', { class: `chat-msg chat-${from}` }, [meta, chatBody(text)]);
  const log = $('chat-log');
  const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  log.append(item);
  // Follow the conversation, unless someone scrolled up to read.
  if (from === 'me' || atEnd) log.scrollTop = log.scrollHeight;
  if (from === 'peer' && document.hidden && chat) {
    chat.unread += 1;
    document.title = `(${chat.unread}) ${baseTitle()}`;
  }
  return item;
}

async function onChatSend(event) {
  event.preventDefault();
  const current = chat;
  if (!current || !current.isOpen) return;
  const area = $('chat-text');
  // Pasted text often starts or ends with empty lines.
  const text = area.value.replace(/^\s*\n|\n\s*$/g, '');
  const error = $('chat-error');
  // The slow-down note stays until the waiting messages are out.
  if (!current.slowed) showMessage(error, '');
  if (text.trim() === '') return;
  if (gd.textByteLength(text) > gd.MAX_CHAT_BYTES) {
    showMessage(error, t('chat.tooLong', { max: formatNumber(gd.MAX_CHAT_BYTES) }));
    return;
  }
  area.value = '';
  fitChatInput();
  const item = addChatMessage('me', text);
  item.classList.add('chat-pending');
  try {
    await sendChatMessage(current, gd.CHAT_TEXT, text, item);
    item.classList.remove('chat-pending');
  } catch (e) {
    if (chat !== current) return;
    if (e instanceof ApiError && e.code === 'seq') {
      // Server and page disagree about the numbering: no way to continue safely.
      endChat('broken', true);
      return;
    }
    if (isChatOver(e)) {
      endChat('peer', false);
      return;
    }
    if (e instanceof ApiError && e.code === 'chat-full') {
      endChat('full', true);
      return;
    }
    item.classList.remove('chat-pending');
    item.classList.add('chat-failed');
    item.querySelector('.chat-meta').append(` · ${t('chat.failed')}`);
    showMessage(error, `${describe(e)} ${t('chat.retryNext')}`);
  }
}

// Phones have no Shift+Enter: there Enter makes a new line and the button sends.
const touchKeyboard = () => window.matchMedia('(pointer: coarse)').matches;

/** The input grows with the text, up to about six lines. */
function fitChatInput() {
  const area = $('chat-text');
  area.style.height = 'auto';
  area.style.height = `${Math.min(area.scrollHeight + 2, 160)}px`;
}

function toggleEmoji(open = $('chat-emoji').hidden) {
  $('chat-emoji').hidden = !open;
  $('chat-emoji-toggle').setAttribute('aria-expanded', String(open));
}

function insertEmoji(emoji) {
  const area = $('chat-text');
  const start = area.selectionStart ?? area.value.length;
  const end = area.selectionEnd ?? start;
  area.setRangeText(emoji, start, end, 'end');
  fitChatInput();
  area.focus();
}

function endChat(reason, tellServer) {
  const current = chat;
  if (!current) return;
  chat = null;
  clearTimeout(current.timer);
  // "Nothing left on the server" only stands there once that is certain.
  $('chat-ended-note').dataset.i18n = 'chat.endedNoteOpen';
  const deleted = () => {
    if (chat) return;
    $('chat-ended-note').dataset.i18n = 'chat.endedNote';
    $('chat-ended-note').textContent = t('chat.endedNote');
  };
  if (tellServer) api.endChat(current.id, current.token).then(deleted, (e) => { if (isChatOver(e)) deleted(); });
  else deleted();
  $('chat-ended-note').textContent = t($('chat-ended-note').dataset.i18n);
  current.session = null;
  current.keys = null;
  current.waiting.length = 0;
  current.outbox.length = 0;
  showMessage($('chat-error'), '');
  $('chat-log').replaceChildren();
  $('chat-text').value = '';
  $('chat-code').textContent = '';
  $('chat-code-small').textContent = '';
  $('chat-link').textContent = '';
  document.title = baseTitle();
  chatEnded = reason;
  renderChatEnded();
  // Only if the chat is on screen: it may end behind a fetched secret, and
  // that one cannot be fetched again.
  if (!$('view-chat').hidden) showView('chat');
  setState('chat', 'ended');
}

// ------------------------------------------------------------------ routing

function route() {
  const [kind, first, second] = location.hash.slice(1).split('/');
  navigation += 1;
  // A new link starts clean: no target, no typed text, no old messages.
  reveal = null;
  answer = null;
  for (const field of ['answer-text', 'reveal-password']) $(field).value = '';
  for (const message of ['answer-error', 'reveal-error', 'reveal-password-error', 'chat-join-error']) showMessage($(message), '');
  renderCount($('answer-text'), $('answer-count'));
  if (kind === 's') {
    startReveal(first, second);
  } else if (kind === 'r') {
    startAnswer(first, second);
  } else if (kind === 'c') {
    startJoinChat(first, second);
  } else if (chat) {
    // A running chat stays on screen; "End" or closing the page ends it.
    showView('chat');
  } else {
    showView('home');
    selectTab(['send', 'request', 'chat', 'status'].includes(kind) ? kind : activeTab);
  }
}

function renderAll() {
  renderTtlSelects();
  renderCount($('send-text'), $('send-count'));
  renderCount($('answer-text'), $('answer-count'));
  renderPasswordMode();
  renderSendResult();
  renderSent();
  renderRequestResult();
  renderList();
  renderChatInvite();
  renderChatEnded();
}

function init() {
  if (!storageOk) {
    $('request-unavailable').hidden = false;
    $('request-form').hidden = true;
  }

  initSite(renderAll);

  $('tab-send').addEventListener('click', () => selectTab('send'));
  $('tab-request').addEventListener('click', () => selectTab('request'));
  $('tab-chat').addEventListener('click', () => selectTab('chat'));
  $('tab-status').addEventListener('click', () => selectTab('status'));
  $('chat-start').addEventListener('click', startChat);
  $('chat-again').addEventListener('click', () => {
    history.replaceState(null, '', `${location.pathname}${location.search}#chat`);
    showView('home');
    selectTab('chat');
    $('chat-start').focus();
  });
  $('chat-confirm').addEventListener('click', onChatConfirm);
  $('chat-reject').addEventListener('click', () => endChat('mismatch', true));
  $('chat-form').addEventListener('submit', onChatSend);
  $('chat-text').addEventListener('input', fitChatInput);
  $('chat-emoji-toggle').addEventListener('click', () => toggleEmoji());
  $('chat-emoji').addEventListener('click', (event) => {
    const button = event.target.closest('[data-emoji]');
    if (button) insertEmoji(button.dataset.emoji);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('chat-emoji').hidden) toggleEmoji(false);
  });
  document.addEventListener('click', (event) => {
    if (!$('chat-emoji').hidden && !event.target.closest('#chat-emoji, #chat-emoji-toggle')) toggleEmoji(false);
  });
  $('chat-text').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !touchKeyboard()) {
      event.preventDefault();
      $('chat-form').requestSubmit();
    }
  });
  for (const button of document.querySelectorAll('[data-chat-end]')) {
    button.addEventListener('click', () => endChat('self', true));
  }
  // Closing or reloading the page ends the chat: the keys are gone with it.
  window.addEventListener('pagehide', () => {
    if (chat) api.endChatBeacon(chat.id, chat.token);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && chat) {
      chat.unread = 0;
      document.title = baseTitle();
    }
  });
  for (const button of document.querySelectorAll('[data-goto-status]')) button.addEventListener('click', gotoStatus);
  $('send-form').addEventListener('submit', onSend);
  $('send-text').addEventListener('input', () => renderCount($('send-text'), $('send-count')));
  $('send-pw').addEventListener('change', renderPasswordMode);
  setupHowTo();
  $('sent-refresh').addEventListener('click', refreshSent);
  $('send-again').addEventListener('click', () => {
    lastSend = null;
    $('send-link').textContent = '';
    $('send-password-out').textContent = '';
    $('send-result').hidden = true;
    $('send-form').hidden = false;
    $('send-text').focus();
  });
  $('request-form').addEventListener('submit', onRequest);
  $('request-again').addEventListener('click', () => {
    lastRequest = null;
    $('request-result').hidden = true;
    $('request-form').hidden = false;
  });
  $('list-refresh').addEventListener('click', refreshStatuses);
  $('reveal-button').addEventListener('click', onReveal);
  $('reveal-password-form').addEventListener('submit', onRevealPassword);
  $('answer-form').addEventListener('submit', onAnswer);
  $('answer-text').addEventListener('input', () => renderCount($('answer-text'), $('answer-count')));

  for (const input of document.querySelectorAll('[data-file-for]')) {
    input.addEventListener('change', () => {
      if (input.files[0]) loadTextFile(input.files[0], $(input.dataset.fileFor));
      input.value = '';
    });
  }
  for (const area of document.querySelectorAll('[data-file-drop]')) {
    area.addEventListener('dragover', (event) => {
      if (![...event.dataTransfer.types].includes('Files')) return;
      event.preventDefault();
      area.classList.add('drop-over');
    });
    area.addEventListener('dragleave', () => area.classList.remove('drop-over'));
    area.addEventListener('drop', (event) => {
      area.classList.remove('drop-over');
      const file = event.dataTransfer.files[0];
      if (!file) return;
      event.preventDefault();
      loadTextFile(file, area);
    });
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-copy]');
    if (button) copyText(button, $(button.dataset.copy).textContent);
    const download = event.target.closest('[data-download]');
    if (download) saveTextFile($(download.dataset.download).textContent);
    const share = event.target.closest('[data-share]');
    // The user closing the share sheet rejects the promise: nothing to report.
    if (share && shareData[share.dataset.share]) navigator.share(shareData[share.dataset.share]).catch(() => {});
  });

  window.addEventListener('hashchange', route);
  route();
  // Once at the start, so that the status tab can show waiting answers.
  if (activeTab !== 'status' && store.requests.all().length > 0) refreshStatuses();

  // Lifetimes and the size limit come from the server; the defaults stay if
  // it cannot be reached. Servers before 0.4 report no max_text_bytes and
  // accept 10,000 bytes.
  api.info().then((info) => {
    if (Array.isArray(info.ttl_options) && info.ttl_options.length > 0) {
      ttlOptions = info.ttl_options;
      renderTtlSelects();
    }
    gd.setMaxTextBytes(Number.isInteger(info.max_text_bytes) ? info.max_text_bytes : 10000);
    renderCount($('send-text'), $('send-count'));
    renderCount($('answer-text'), $('answer-count'));
  }).catch(() => {});

  planChecks();
}

/**
 * Once a minute: answers to open requests (for the count on the status tab),
 * and read receipts while the status tab is open. After a failed check
 * (status unknown, also from a check started by hand or by a tab switch) the
 * next one comes sooner: 10, 20, 40 seconds, then once a minute again.
 */
let checkTimer = null;
let checkFailures = 0;
let checking = false;

const anyUnknown = () => [...statuses.values()].includes('unknown')
  || [...sentStatuses.values()].some((info) => info.status === 'unknown');

/** fromTimer: only the timer's own failures make the wait longer. */
function planChecks(fromTimer = false) {
  if (checking) return;
  if (!anyUnknown()) checkFailures = 0;
  else checkFailures = fromTimer ? checkFailures + 1 : Math.max(checkFailures, 1);
  const delay = checkFailures === 0 ? 60000 : Math.min(60000, 10000 * 2 ** (checkFailures - 1));
  clearTimeout(checkTimer);
  checkTimer = setTimeout(runChecks, delay);
}

async function runChecks() {
  checking = true;
  try {
    if (document.hidden || $('view-home').hidden) return;
    const open = (state) => state === 'pending' || state === 'unknown';
    const jobs = [];
    if ([...statuses.values()].some(open)) jobs.push(refreshStatuses());
    const unread = [...sentStatuses.values()].some((info) => info.status === 'waiting' || info.status === 'unknown');
    if (unread && (activeTab === 'status' || anyUnknown())) jobs.push(refreshSent());
    await Promise.all(jobs);
  } finally {
    checking = false;
    planChecks(true);
  }
}

init();
