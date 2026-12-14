// ghostdrop user interface. Three views, chosen by the URL fragment:
//   (none)            send a secret, create a request or see their status
//                     (#send, #request and #status pick the tab)
//   #s/<id>/<key>     recipient of a one-time link
//   #r/<id>/<fp>      sender answering a request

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

function describe(error) {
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

async function busy(button, busyKey, work) {
  button.disabled = true;
  button.textContent = t(busyKey);
  try {
    return await work();
  } finally {
    button.disabled = false;
    button.textContent = t(button.dataset.i18n);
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
  for (const view of ['home', 'reveal', 'answer']) $(`view-${view}`).hidden = view !== name;
  $('back').hidden = name === 'home';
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
  for (const tab of ['send', 'request', 'status']) {
    $(`tab-${tab}`).setAttribute('aria-selected', String(tab === name));
    $(`panel-${tab}`).hidden = tab !== name;
  }
  if (name === 'status') {
    refreshSent();
    refreshStatuses();
  }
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
  const now = Math.floor(Date.now() / 1000);
  const waiting = store.requests.all().filter((entry) => entry.expires >= now && statuses.get(entry.id) === 'answered').length;
  $('status-count').textContent = String(waiting);
  $('status-count').hidden = waiting === 0;
  $('status-count').setAttribute('aria-label', plural('status.answers', waiting));
}

function passwordMode() {
  return document.querySelector('input[name="send-pw"]:checked').value;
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
  const text = t('share.sendText', { date: formatDate(lastSend.expires) });
  renderShare('send', lastSend.link, t('share.sendSubject'),
    lastSend.mode === 'none' ? text : `${text} ${t('share.sendPassword')}`);
}

// ------------------------------------------- sent secrets and read receipts

function sentEntries() {
  return storageOk ? store.sent.all() : volatileSent;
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
  }[info.status]();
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
    if (storageOk) store.sent.remove(entry.id);
    else volatileSent.splice(volatileSent.indexOf(entry), 1);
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
  const failed = el('p', { class: 'notice notice-warn', 'data-i18n': 'sent.revokeFailed', text: t('sent.revokeFailed'), hidden: '' });
  const step = (asking) => {
    actions.replaceChildren(...(asking ? [confirm, back] : [revoke, remove]));
    ask.hidden = !asking;
  };
  revoke.addEventListener('click', () => step(true));
  back.addEventListener('click', () => step(false));
  confirm.addEventListener('click', async () => {
    failed.hidden = true;
    try {
      await busy(confirm, 'sent.revoking', async () => {
        const result = await api.revokeSecret(entry.id, entry.token);
        sentStatuses.set(entry.id, { status: result.status, at: result.revoked_at ?? result.read_at });
      });
      renderSent();
    } catch (e) {
      step(false);
      failed.hidden = false;
    }
  });
  item.insertBefore(ask, actions);
  item.append(failed);
  step(false);
  return item;
}

function renderSent() {
  const entries = sentEntries();
  $('sent-list-wrap').hidden = entries.length === 0;
  $('sent-list').replaceChildren(...entries.map(renderSentEntry));
  renderStatusTab();
}

async function refreshSent() {
  await Promise.all(sentEntries().map(async (entry) => {
    const known = sentStatuses.get(entry.id);
    if (known && known.status !== 'waiting' && known.status !== 'unknown') return;
    try {
      const receipt = await api.secretReceipt(entry.id, entry.token);
      sentStatuses.set(entry.id, { status: receipt.status, at: receipt.revoked_at ?? receipt.read_at });
    } catch (e) {
      sentStatuses.set(entry.id, { status: e instanceof ApiError && e.status === 403 ? 'gone' : 'unknown' });
    }
  }));
  renderSent();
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
    await busy($('send-submit'), 'send.busy', async () => {
      if (text.trim() === '') throw new gd.CryptoError('empty');
      const sealed = await gd.sealSecret(text, password);
      const receipt = gd.newReceipt();
      const { id, expires } = await api.createSecret(sealed.blob, ttl, receipt.tokenHash);
      const entry = { id, expires, token: receipt.token, created: Math.floor(Date.now() / 1000), label };
      if (storageOk) store.sent.add(entry);
      else volatileSent.unshift(entry);
      sentStatuses.set(id, { status: 'waiting' });
      lastSend = { link: `${pageUrl()}#s/${id}/${sealed.key}`, expires, mode, generated: mode === 'auto' ? password : null };
    });
  } catch (e) {
    showMessage(error, describe(e));
    return;
  }
  $('send-text').value = '';
  $('send-label').value = '';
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
      store.requests.add({
        id, label, expires,
        created: Math.floor(Date.now() / 1000),
        secretKey: request.secretKey,
        token: request.token,
        fp: request.fingerprint,
      });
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
  const now = Math.floor(Date.now() / 1000);
  const status = entry.expires < now ? 'gone' : statuses.get(entry.id) || 'unknown';
  const statusText = status === 'pending'
    ? `${t('list.pending')}, ${t('list.expires', { date: formatDate(entry.expires) })}`
    : t(`list.${status}`);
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
  remove.addEventListener('click', () => removeEntry(entry, status, remove));
  actions.append(remove);

  return el('li', { class: `item item-${status}` }, [
    el('p', { class: 'item-title', text: entryTitle(entry) }),
    el('p', { class: 'item-status', text: statusText }),
    actions,
  ]);
}

function renderList() {
  const entries = store.requests.all();
  $('request-list-wrap').hidden = entries.length === 0 && opened.length === 0;
  $('request-list').replaceChildren(...opened.map(renderOpened), ...entries.map(renderEntry));
  renderStatusTab();
}

async function refreshStatuses() {
  const now = Math.floor(Date.now() / 1000);
  await Promise.all(store.requests.all().filter((entry) => entry.expires >= now).map(async (entry) => {
    try {
      const info = await api.getRequest(entry.id);
      statuses.set(entry.id, !info.exists ? 'gone' : info.answered ? 'answered' : 'pending');
    } catch {
      statuses.set(entry.id, 'unknown');
    }
  }));
  renderList();
}

async function openAnswer(entry, button) {
  try {
    await busy(button, 'list.opening', async () => {
      const result = await api.collectAnswer(entry.id, entry.token);
      if (result.status !== 'answered') {
        statuses.set(entry.id, 'pending');
        return;
      }
      // From here on the server no longer has the answer.
      let text = null;
      try {
        text = await gd.openAnswer(result.blob, entry.secretKey);
      } catch { /* shown as failed below */ }
      store.requests.remove(entry.id);
      opened.unshift({ entry, text, failed: text === null });
    });
  } catch (e) {
    statuses.set(entry.id, e instanceof ApiError && e.status === 404 ? 'gone' : 'unknown');
  }
  renderList();
}

async function removeEntry(entry, status, button) {
  button.disabled = true;
  if (status !== 'gone') {
    try {
      await api.cancelRequest(entry.id, entry.token);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) {
        button.disabled = false;
        button.textContent = describe(e);
        return;
      }
    }
  }
  store.requests.remove(entry.id);
  statuses.delete(entry.id);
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
    setState('reveal', exists ? 'ready' : 'gone');
  } catch (e) {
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
  try {
    await busy($('reveal-button'), 'reveal.busy', async () => {
      reveal.blob = (await api.takeSecret(reveal.id)).blob;
    });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) setState('reveal', 'gone');
    else showMessage(error, describe(e));
    return;
  }
  // The key is in memory now; take it out of the address bar and history.
  history.replaceState(null, '', location.pathname + location.search);
  try {
    if (gd.secretNeedsPassword(reveal.blob)) {
      setState('reveal', 'password');
      $('reveal-password').focus();
      return;
    }
    showSecret(await gd.openSecret(reveal.blob, reveal.key));
  } catch {
    showError('reveal', t('reveal.undecryptable'), null);
  }
}

async function onRevealPassword(event) {
  event.preventDefault();
  const error = $('reveal-password-error');
  showMessage(error, '');
  try {
    const typed = $('reveal-password').value;
    const text = await busy($('reveal-password-submit'), 'reveal.decrypting', async () => {
      try {
        return await gd.openSecret(reveal.blob, reveal.key, typed);
      } catch (e) {
        // A pasted password often carries a stray space or line break.
        if (!(e instanceof gd.CryptoError && e.code === 'password') || typed === typed.trim()) throw e;
        return gd.openSecret(reveal.blob, reveal.key, typed.trim());
      }
    });
    $('reveal-password').value = '';
    showSecret(text);
  } catch (e) {
    if (e instanceof gd.CryptoError && e.code === 'password') {
      showMessage(error, t('reveal.wrongPassword'));
      $('reveal-password').select();
    } else {
      showError('reveal', t('reveal.undecryptable'), null);
    }
  }
}

// --------------------------------------------------- sender answering a request

async function startAnswer(id, fp) {
  showView('answer');
  if (!ID_RE.test(id || '') || !ID_RE.test(fp || '')) {
    setState('answer', 'badlink');
    return;
  }
  setState('answer', 'checking');
  try {
    const info = await api.getRequest(id);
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
    showError('answer', describe(e), () => startAnswer(id, fp));
  }
}

async function onAnswer(event) {
  event.preventDefault();
  const error = $('answer-error');
  showMessage(error, '');
  const text = $('answer-text').value;
  try {
    await busy($('answer-submit'), 'answer.busy', async () => {
      if (text.trim() === '') throw new gd.CryptoError('empty');
      const blob = await gd.sealAnswer(text, answer.publicKey, answer.fp);
      await api.answerRequest(answer.id, blob);
    });
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) setState('answer', 'answered');
    else if (e instanceof ApiError && e.status === 404) setState('answer', 'gone');
    else if (e instanceof gd.CryptoError && e.code === 'fingerprint') setState('answer', 'mismatch');
    else showMessage(error, describe(e));
    return;
  }
  $('answer-text').value = '';
  answer = null;
  setState('answer', 'done');
}

// ------------------------------------------------------------------ routing

function route() {
  const [kind, first, second] = location.hash.slice(1).split('/');
  if (kind === 's') {
    startReveal(first, second);
  } else if (kind === 'r') {
    startAnswer(first, second);
  } else {
    showView('home');
    selectTab(['send', 'request', 'status'].includes(kind) ? kind : activeTab);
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
}

function init() {
  if (!storageOk) {
    $('request-unavailable').hidden = false;
    $('request-form').hidden = true;
  }

  initSite(renderAll);

  $('tab-send').addEventListener('click', () => selectTab('send'));
  $('tab-request').addEventListener('click', () => selectTab('request'));
  $('tab-status').addEventListener('click', () => selectTab('status'));
  for (const button of document.querySelectorAll('[data-goto-status]')) button.addEventListener('click', gotoStatus);
  $('send-form').addEventListener('submit', onSend);
  $('send-text').addEventListener('input', () => renderCount($('send-text'), $('send-count')));
  for (const radio of document.querySelectorAll('input[name="send-pw"]')) radio.addEventListener('change', renderPasswordMode);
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

  // Once a minute: answers to open requests (for the count on the status
  // tab), and read receipts while the status tab is open.
  setInterval(() => {
    if (document.hidden || $('view-home').hidden) return;
    if ([...statuses.values()].includes('pending')) refreshStatuses();
    if (activeTab === 'status' && [...sentStatuses.values()].some((info) => info.status === 'waiting')) refreshSent();
  }, 60000);
}

init();
