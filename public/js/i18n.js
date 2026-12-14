// German and English texts. Keep both languages in step.

export const texts = {
  de: {
    'switch.lang': 'Sprache wechseln: Deutsch oder English',
    'switch.theme': 'Zwischen hell und dunkel wechseln',
    'more.title': 'Mehr dazu',
    'more.docs': 'Doku: Bedienung, Schutz und Grenzen',
    'more.faq': 'FAQ: die häufigsten Fragen',
    'more.source': 'Quelltext und Anleitung zum Selbstbetrieb auf GitHub',
    'trust.title': 'Worauf du dich verlassen kannst',
    'trust.1.title': 'Ende-zu-Ende verschlüsselt',
    'trust.1.text': 'Nur die Browser von Absender und Empfänger ver- und entschlüsseln. Der Server sieht das Geheimnis zu keinem Zeitpunkt im Klartext.',
    'trust.2.title': 'Zerstört sich selbst',
    'trust.2.text': 'Mit dem ersten Abruf löscht der Server seine Kopie. Ruft niemand das Geheimnis ab, verfällt es nach der gewählten Zeit.',
    'trust.3.title': 'Offener Quelltext',
    'trust.3.text': 'Der gesamte Code liegt öffentlich auf GitHub. Du kannst prüfen, was er tut, oder ghostdrop selbst betreiben.',
    'trust.3.link': 'Quelltext ansehen',
    'trust.4.title': 'Bereit für Quantencomputer',
    'trust.4.text': 'Beim Anfordern schützt X-Wing (ML-KEM-768 und X25519) die Übergabe. Das hält auch gegen Angreifer, die heute mitschneiden und später einen Quantencomputer haben.',
    lead: 'Übergib ein Passwort oder einen Schlüssel so, dass er nach dem Lesen vom Server verschwindet.',
    'tab.send': 'Senden',
    'tab.request': 'Anfordern',
    'tab.status': 'Status',
    'status.empty': 'Hier stehen deine gesendeten Geheimnisse und Anfragen, sobald es welche gibt. Die Liste steht nur in diesem Browser.',
    'status.goto': 'Zum Status',
    'status.answers': ['{n} Antwort zum Abholen', '{n} Antworten zum Abholen'],
    'send.noteLabel': 'Notiz für dich (optional)',
    'send.noteHint': 'Die Notiz bleibt in diesem Browser und geht nicht an den Server, zum Beispiel „WLAN Büro für Anna“.',
    ttl: 'Gültig für',
    copy: 'Kopieren',
    'share.label': 'Gibt nur den Link weiter.',
    'share.native': 'Teilen …',
    'share.sendSubject': 'Ein Geheimnis für dich, nur einmal abrufbar',
    'share.sendText': 'Hier ist ein Einmal-Link von ghostdrop. Er lässt sich nur einmal öffnen und gilt bis {date}.',
    'share.sendPassword': 'Das Passwort bekommst du auf einem anderen Weg.',
    'share.requestSubject': 'Bitte schick mir das Geheimnis über diesen Link',
    'share.requestText': 'Bitte trag das Geheimnis über diesen Link ein. Dein Browser verschlüsselt es so, dass nur ich es lesen kann. Der Link gilt bis {date}.',
    copied: 'Kopiert',
    checking: 'Prüfe den Link …',
    retry: 'Noch einmal versuchen',
    back: 'Eigenes Geheimnis senden oder anfordern',

    'send.label': 'Geheimnis',
    'send.placeholder': 'Passwort, PSK, API-Key …',
    'send.pwLegend': 'Passwort zum Entschlüsseln',
    'send.pwAuto': 'Automatisch erzeugen',
    'send.pwOwn': 'Eigenes Passwort',
    'send.pwNone': 'Ohne Passwort',
    'send.pwHintAuto': 'ghostdrop erzeugt ein Passwort. Der Empfänger braucht Link und Passwort.',
    'send.pwHintOwn': 'Der Empfänger braucht Link und Passwort.',
    'send.pwHintNone': 'Der Link allein öffnet das Geheimnis. Wer ihn unterwegs mitliest, kann es vor dem Empfänger abrufen.',
    'send.password': 'Dein Passwort',
    'send.submit': 'Link erzeugen',
    'send.busy': 'Verschlüssele …',
    'send.doneTitle': 'Dein Einmal-Link',
    'send.pwResultTitle': 'Passwort',
    'send.done1': 'Der Link lässt sich nur einmal öffnen. Danach löscht der Server das Geheimnis.',
    'send.doneAuto': 'Gib Link und Passwort auf zwei verschiedenen Wegen weiter, zum Beispiel den Link per Mail und das Passwort am Telefon.',
    'send.doneOwn': 'Das Passwort steht nicht im Link. Nenn es dem Empfänger auf einem anderen Weg, zum Beispiel am Telefon.',
    'send.doneNone': 'Der Schlüssel steht hinter dem # und erreicht den Server nicht. Wer den Link unterwegs mitliest, kann das Geheimnis aber vor dem Empfänger abrufen.',
    'send.doneReceipt': 'Unter „Status“ siehst du, ob der Link geöffnet wurde.',
    'send.again': 'Weiteres Geheimnis senden',

    'request.intro': 'Du brauchst ein Geheimnis von jemandem? Erzeuge einen Anfrage-Link und schick ihn los. Im Link steht kein Schlüssel, Mitlesen ist also zwecklos. Die Antwort kann nur dieser Browser öffnen.',
    'request.label': 'Notiz für dich (optional)',
    'request.labelHint': 'Die Notiz bleibt in diesem Browser, zum Beispiel „PSK Tunnel Partner X“.',
    'request.submit': 'Anfrage-Link erzeugen',
    'request.busy': 'Erzeuge Schlüsselpaar …',
    'request.doneTitle': 'Dein Anfrage-Link',
    'request.done1': 'Schick den Link an die Person, die dir das Geheimnis geben soll.',
    'request.done2': 'Öffne die Antwort später unter „Status“: in diesem Browser auf diesem Gerät. Der private Schlüssel liegt nur hier.',
    'request.done3': 'Prüfcode zum Vergleichen am Telefon:',
    'request.again': 'Weitere Anfrage erzeugen',
    'request.unavailable': 'Dieser Browser erlaubt keinen lokalen Speicher. Anfragen brauchen ihn für den privaten Schlüssel. Verlass den privaten Modus oder nimm einen anderen Browser.',

    'sent.title': 'Gesendet',
    'sent.hint': 'Die Liste steht nur in diesem Browser. Das Geheimnis und den Link speichert sie nicht.',
    'sent.item': 'Gesendet am {date}',
    'sent.waiting': 'Noch nicht abgerufen, gültig bis {date}',
    'sent.read': 'Abgerufen am {date}',
    'sent.expired': 'Abgelaufen, niemand hat es abgerufen',
    'sent.gone': 'Lesebestätigung nicht mehr verfügbar',
    'sent.revoked': 'Zurückgerufen am {date}, der Link ist wertlos',
    'sent.revoke': 'Zurückrufen',
    'sent.revokeAsk': 'Der Server löscht das Geheimnis sofort. Der Link führt danach ins Leere.',
    'sent.revokeConfirm': 'Jetzt löschen',
    'sent.revokeBack': 'Abbrechen',
    'sent.revoking': 'Lösche …',
    'sent.revokeFailed': 'Zurückrufen hat nicht geklappt. Versuch es noch einmal.',
    'sent.remove': 'Aus Liste entfernen',

    'list.title': 'Angefordert',
    'list.refresh': 'Aktualisieren',
    'list.hint': 'Diese Liste steht nur in diesem Browser. Löschst du die Browserdaten, kannst du offene Antworten nicht mehr öffnen.',
    'list.unnamed': 'Anfrage vom {date}',
    'list.pending': 'Wartet auf Antwort',
    'list.answered': 'Antwort liegt bereit',
    'list.gone': 'Abgelaufen',
    'list.unknown': 'Status unbekannt',
    'list.expires': 'gültig bis {date}',
    'list.open': 'Antwort öffnen',
    'list.opening': 'Entschlüssele …',
    'list.copyLink': 'Link kopieren',
    'list.cancel': 'Zurückziehen',
    'list.remove': 'Entfernen',
    'list.hide': 'Ausblenden',
    'list.opened': 'Der Server hat die Antwort gelöscht. Kopier sie jetzt: Nach „Ausblenden“ oder dem Schließen der Seite ist sie weg.',
    'list.openFailed': 'Die Antwort lässt sich mit dem Schlüssel aus diesem Browser nicht öffnen. Bitte um eine neue Antwort auf eine neue Anfrage.',

    'reveal.title': 'Jemand hat dir ein Geheimnis geschickt',
    'reveal.text': 'Du kannst es nur einmal anzeigen. Danach löscht der Server es.',
    'reveal.button': 'Geheimnis anzeigen',
    'reveal.busy': 'Hole das Geheimnis …',
    'reveal.passwordTitle': 'Passwort eingeben',
    'reveal.passwordText': 'Der Absender hat das Geheimnis zusätzlich mit einem Passwort geschützt. Der Server hat es schon gelöscht, lass diese Seite also offen, bis du es entschlüsselt hast.',
    'reveal.passwordLabel': 'Passwort',
    'reveal.decrypt': 'Entschlüsseln',
    'reveal.decrypting': 'Entschlüssele …',
    'reveal.wrongPassword': 'Das Passwort stimmt nicht.',
    'reveal.shownTitle': 'Das Geheimnis',
    'reveal.shownText': 'Der Server hat es gelöscht. Kopier es jetzt, nach dem Schließen der Seite ist es weg.',
    'reveal.goneTitle': 'Dieses Geheimnis gibt es nicht mehr',
    'reveal.goneText': 'Jemand hat es schon abgerufen, es ist abgelaufen, oder der Absender hat es zurückgerufen. Hast du es nicht selbst geöffnet, dann bitte den Absender um ein neues und sag ihm, dass ein Dritter es gelesen haben kann.',
    'reveal.undecryptable': 'Das Geheimnis lässt sich mit diesem Link nicht entschlüsseln. Der Server hat es schon gelöscht. Bitte den Absender um einen neuen Link.',

    'answer.title': 'Jemand bittet dich um ein Geheimnis',
    'answer.text': 'Dein Browser verschlüsselt es mit dem öffentlichen Schlüssel der Anfrage (X-Wing: ML-KEM-768 und X25519). Öffnen kann es nur der Browser, der die Anfrage erstellt hat.',
    'answer.fp': 'Prüfcode der Anfrage:',
    'answer.submit': 'Verschlüsselt senden',
    'answer.busy': 'Verschlüssele …',
    'answer.doneTitle': 'Gesendet',
    'answer.doneText': 'Sag dem Empfänger Bescheid, dass die Antwort bereitliegt. Er öffnet sie in dem Browser, in dem er die Anfrage erstellt hat.',
    'answer.answeredTitle': 'Diese Anfrage ist schon beantwortet',
    'answer.answeredText': 'Jede Anfrage nimmt nur eine Antwort an. Hast du sie nicht selbst geschickt, sag dem Empfänger Bescheid.',
    'answer.goneTitle': 'Diese Anfrage gibt es nicht mehr',
    'answer.goneText': 'Sie ist abgelaufen, der Empfänger hat sie zurückgezogen oder die Antwort schon abgeholt.',
    'answer.mismatchTitle': 'Schlüssel passt nicht zum Link',
    'answer.mismatchText': 'Der Schlüssel vom Server gehört nicht zu diesem Link. Sende nichts und bitte den Empfänger um einen neuen Link.',

    'badlink.title': 'Der Link ist unvollständig',
    'badlink.text': 'Kopier ihn noch einmal komplett, mit allem hinter dem #.',

    'journey.title': 'Der Weg deines Geheimnisses',
    'flow.sender': 'Absender',
    'flow.server': 'Server',
    'flow.recipient': 'Empfänger',
    'flow.channel': 'Mail, Chat oder Messenger',
    'flow.1': 'Dein Browser verschlüsselt das Geheimnis.',
    'flow.2': 'Der Server bekommt nur verschlüsselten Text.',
    'flow.3': 'Den Link mit dem Schlüssel gibst du selbst weiter.',
    'flow.4': 'Der Empfänger entschlüsselt, der Server löscht.',




    'foot.by': 'von',
    'foot.license': 'Open Source unter Apache-2.0',
    'foot.support': 'Unterstützen',
    'foot.imprint': 'Impressum',
    'foot.privacy': 'Datenschutz',

    'count.bytes': '{n} von {max} Bytes',
    'file.load': 'Textdatei laden',
    'file.save': 'Als Datei speichern',
    'file.notText': 'Das ist keine Textdatei. ghostdrop überträgt nur Text, zum Beispiel eine Konfiguration oder einen Schlüssel.',
    'file.tooBig': 'Die Datei hat {n} Bytes, erlaubt sind {max}.',
    'file.name': 'geheimnis.txt',
    'error.title': 'Das hat nicht geklappt',
    'error.empty': 'Gib ein Geheimnis ein.',
    'error.noPassword': 'Gib ein Passwort ein oder wähle eine andere Option.',
    'error.tooLong': 'Das Geheimnis ist zu lang. Erlaubt sind {max} Bytes.',
    'error.network': 'Der Server ist nicht erreichbar. Prüf deine Verbindung und versuch es noch einmal.',
    'error.rate': 'Zu viele Anfragen von deinem Anschluss. Versuch es in {minutes} wieder.',
    'error.server': 'Der Server hat die Anfrage abgelehnt ({code}).',
    'error.clipboard': 'Kopieren hat nicht geklappt. Markier den Text und kopier ihn von Hand.',
    'unit.minute': ['{n} Minute', '{n} Minuten'],
    'unit.hour': ['{n} Stunde', '{n} Stunden'],
    'unit.day': ['{n} Tag', '{n} Tage'],
    expires: 'Gültig bis {date}',
  },

  en: {
    'switch.lang': 'Switch language: Deutsch or English',
    'switch.theme': 'Switch between light and dark',
    'more.title': 'More',
    'more.docs': 'Docs: how to use it, what it protects, where the limits are',
    'more.faq': 'FAQ: the most common questions',
    'more.source': 'Source code and self-hosting guide on GitHub',
    'trust.title': 'What you can rely on',
    'trust.1.title': 'End-to-end encrypted',
    'trust.1.text': 'Only the browsers of sender and recipient encrypt and decrypt. The server does not see the secret in plain text at any point.',
    'trust.2.title': 'Destroys itself',
    'trust.2.text': 'With the first fetch the server deletes its copy. If nobody fetches the secret, it expires after the chosen time.',
    'trust.3.title': 'Open source',
    'trust.3.text': 'All of the code is public on GitHub. You can check what it does, or run ghostdrop yourself.',
    'trust.3.link': 'View the source',
    'trust.4.title': 'Ready for quantum computers',
    'trust.4.text': 'In request mode X-Wing (ML-KEM-768 and X25519) protects the handover. That also holds against attackers who record today and own a quantum computer later.',
    lead: 'Hand over a password or a key so that it is gone from the server once it has been read.',
    'tab.send': 'Send',
    'tab.request': 'Request',
    'tab.status': 'Status',
    'status.empty': 'Your sent secrets and requests show up here once there are any. The list exists only in this browser.',
    'status.goto': 'Go to status',
    'status.answers': ['{n} answer to collect', '{n} answers to collect'],
    'send.noteLabel': 'Note to yourself (optional)',
    'send.noteHint': 'The note stays in this browser and never goes to the server, for example “Office Wi-Fi for Anna”.',
    ttl: 'Valid for',
    copy: 'Copy',
    'share.label': 'Passes on the link only.',
    'share.native': 'Share …',
    'share.sendSubject': 'A secret for you, opens only once',
    'share.sendText': 'Here is a one-time link from ghostdrop. It opens only once and is valid until {date}.',
    'share.sendPassword': 'You will get the password by another route.',
    'share.requestSubject': 'Please send me the secret through this link',
    'share.requestText': 'Please enter the secret through this link. Your browser encrypts it so that only I can read it. The link is valid until {date}.',
    copied: 'Copied',
    checking: 'Checking the link …',
    retry: 'Try again',
    back: 'Send or request a secret yourself',

    'send.label': 'Secret',
    'send.placeholder': 'Password, PSK, API key …',
    'send.pwLegend': 'Password for decryption',
    'send.pwAuto': 'Generate automatically',
    'send.pwOwn': 'Own password',
    'send.pwNone': 'No password',
    'send.pwHintAuto': 'ghostdrop generates a password. The recipient needs the link and the password.',
    'send.pwHintOwn': 'The recipient needs the link and the password.',
    'send.pwHintNone': 'The link alone opens the secret. Someone who reads it on its way can fetch the secret before the recipient does.',
    'send.password': 'Your password',
    'send.submit': 'Create link',
    'send.busy': 'Encrypting …',
    'send.doneTitle': 'Your one-time link',
    'send.pwResultTitle': 'Password',
    'send.done1': 'The link opens only once. After that the server deletes the secret.',
    'send.doneAuto': 'Pass on the link and the password by two different routes, for example the link by mail and the password on the phone.',
    'send.doneOwn': 'The password is not part of the link. Tell the recipient some other way, for example on the phone.',
    'send.doneNone': 'The key sits behind the # and does not reach the server. Someone who reads the link on its way can still fetch the secret before the recipient does.',
    'send.doneReceipt': 'Under “Status” you can see whether the link has been opened.',
    'send.again': 'Send another secret',

    'request.intro': 'Need a secret from someone? Create a request link and send it to them. The link holds no key, so intercepting it is pointless. Only this browser can open the answer.',
    'request.label': 'Note to yourself (optional)',
    'request.labelHint': 'The note stays in this browser, for example “PSK tunnel partner X”.',
    'request.submit': 'Create request link',
    'request.busy': 'Generating key pair …',
    'request.doneTitle': 'Your request link',
    'request.done1': 'Send the link to the person who should give you the secret.',
    'request.done2': 'Open the answer later under “Status”: in this browser on this device. The private key exists only here.',
    'request.done3': 'Check code to compare on the phone:',
    'request.again': 'Create another request',
    'request.unavailable': 'This browser does not allow local storage. Requests need it for the private key. Leave private mode or use another browser.',

    'sent.title': 'Sent',
    'sent.hint': 'This list exists only in this browser. It does not store the secret or the link.',
    'sent.item': 'Sent on {date}',
    'sent.waiting': 'Not fetched yet, valid until {date}',
    'sent.read': 'Fetched on {date}',
    'sent.expired': 'Expired, nobody fetched it',
    'sent.gone': 'Read receipt no longer available',
    'sent.revoked': 'Revoked on {date}, the link is worthless',
    'sent.revoke': 'Revoke',
    'sent.revokeAsk': 'The server deletes the secret at once. After that the link leads nowhere.',
    'sent.revokeConfirm': 'Delete now',
    'sent.revokeBack': 'Cancel',
    'sent.revoking': 'Deleting …',
    'sent.revokeFailed': 'Revoking did not work. Try again.',
    'sent.remove': 'Remove from list',

    'list.title': 'Requested',
    'list.refresh': 'Refresh',
    'list.hint': 'This list exists only in this browser. If you clear the browser data, you can no longer open pending answers.',
    'list.unnamed': 'Request from {date}',
    'list.pending': 'Waiting for an answer',
    'list.answered': 'Answer is ready',
    'list.gone': 'Expired',
    'list.unknown': 'Status unknown',
    'list.expires': 'valid until {date}',
    'list.open': 'Open answer',
    'list.opening': 'Decrypting …',
    'list.copyLink': 'Copy link',
    'list.cancel': 'Withdraw',
    'list.remove': 'Remove',
    'list.hide': 'Hide',
    'list.opened': 'The server has deleted the answer. Copy it now: it is gone once you hide it or close this page.',
    'list.openFailed': 'The key in this browser cannot open the answer. Ask for a new answer to a new request.',

    'reveal.title': 'Someone sent you a secret',
    'reveal.text': 'You can show it only once. After that the server deletes it.',
    'reveal.button': 'Show secret',
    'reveal.busy': 'Fetching the secret …',
    'reveal.passwordTitle': 'Enter the password',
    'reveal.passwordText': 'The sender protected the secret with an extra password. The server has already deleted it, so keep this page open until you have decrypted it.',
    'reveal.passwordLabel': 'Password',
    'reveal.decrypt': 'Decrypt',
    'reveal.decrypting': 'Decrypting …',
    'reveal.wrongPassword': 'The password is wrong.',
    'reveal.shownTitle': 'The secret',
    'reveal.shownText': 'The server has deleted it. Copy it now, it is gone once you close this page.',
    'reveal.goneTitle': 'This secret no longer exists',
    'reveal.goneText': 'Someone has already fetched it, it has expired, or the sender has revoked it. If you did not open it yourself, ask the sender for a new one and tell them a third party may have read it.',
    'reveal.undecryptable': 'This link cannot decrypt the secret. The server has already deleted it. Ask the sender for a new link.',

    'answer.title': 'Someone asks you for a secret',
    'answer.text': 'Your browser encrypts it with the public key of the request (X-Wing: ML-KEM-768 and X25519). Only the browser that created the request can open it.',
    'answer.fp': 'Check code of the request:',
    'answer.submit': 'Encrypt and send',
    'answer.busy': 'Encrypting …',
    'answer.doneTitle': 'Sent',
    'answer.doneText': 'Tell the recipient that the answer is ready. They open it in the browser in which they created the request.',
    'answer.answeredTitle': 'This request has already been answered',
    'answer.answeredText': 'Each request takes only one answer. If you did not send it yourself, tell the recipient.',
    'answer.goneTitle': 'This request no longer exists',
    'answer.goneText': 'It has expired, or the recipient has withdrawn it or already collected the answer.',
    'answer.mismatchTitle': 'Key does not match the link',
    'answer.mismatchText': 'The key from the server does not belong to this link. Send nothing and ask the recipient for a new link.',

    'badlink.title': 'The link is incomplete',
    'badlink.text': 'Copy it again in full, including everything after the #.',

    'journey.title': 'The path of your secret',
    'flow.sender': 'Sender',
    'flow.server': 'Server',
    'flow.recipient': 'Recipient',
    'flow.channel': 'Mail, chat or messenger',
    'flow.1': 'Your browser encrypts the secret.',
    'flow.2': 'The server receives only encrypted text.',
    'flow.3': 'You pass on the link with the key yourself.',
    'flow.4': 'The recipient decrypts, the server deletes.',




    'foot.by': 'by',
    'foot.license': 'open source under Apache-2.0',
    'foot.support': 'Support',
    'foot.imprint': 'Legal notice',
    'foot.privacy': 'Privacy',

    'count.bytes': '{n} of {max} bytes',
    'file.load': 'Load text file',
    'file.save': 'Save as file',
    'file.notText': 'This is not a text file. ghostdrop transfers text only, for example a configuration or a key.',
    'file.tooBig': 'The file has {n} bytes, the limit is {max}.',
    'file.name': 'secret.txt',
    'error.title': 'That did not work',
    'error.empty': 'Enter a secret.',
    'error.noPassword': 'Enter a password or choose another option.',
    'error.tooLong': 'The secret is too long. The limit is {max} bytes.',
    'error.network': 'The server cannot be reached. Check your connection and try again.',
    'error.rate': 'Too many requests from your connection. Try again in {minutes}.',
    'error.server': 'The server rejected the request ({code}).',
    'error.clipboard': 'Copying did not work. Select the text and copy it by hand.',
    'unit.minute': ['{n} minute', '{n} minutes'],
    'unit.hour': ['{n} hour', '{n} hours'],
    'unit.day': ['{n} day', '{n} days'],
    expires: 'Valid until {date}',
  },
};

// An installation can add or replace texts: a classic script loaded before
// the page's module sets GHOSTDROP_TEXTS = { de: {…}, en: {…} }.
for (const [code, extra] of Object.entries(globalThis.GHOSTDROP_TEXTS || {})) {
  if (texts[code] && extra && typeof extra === 'object') Object.assign(texts[code], extra);
}

const STORAGE_KEY = 'ghostdrop-lang';
let lang = 'en';

export function initLang() {
  let stored = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch { /* storage blocked */ }
  const fromUrl = new URLSearchParams(location.search).get('lang');
  const wanted = fromUrl || stored || (navigator.language || 'en').slice(0, 2);
  lang = texts[wanted] ? wanted : 'en';
  return lang;
}

export function getLang() {
  return lang;
}

export function setLang(next) {
  if (!texts[next]) return;
  lang = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch { /* storage blocked */ }
}

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : `{${name}}`));
}

export function t(key, vars = {}) {
  const value = texts[lang][key] ?? texts.en[key] ?? key;
  return fill(Array.isArray(value) ? value[1] : value, vars);
}

/** Singular or plural form: "1 day", "7 days". */
export function plural(key, n) {
  const [one, many] = texts[lang][key];
  return fill(n === 1 ? one : many, { n: formatNumber(n) });
}

export function formatNumber(n) {
  return new Intl.NumberFormat(lang).format(n);
}

export function formatDuration(seconds) {
  if (seconds % 86400 === 0) return plural('unit.day', seconds / 86400);
  if (seconds % 3600 === 0) return plural('unit.hour', seconds / 3600);
  return plural('unit.minute', Math.max(1, Math.round(seconds / 60)));
}

export function formatDate(unixSeconds) {
  return new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(unixSeconds * 1000));
}

export function applyTexts(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
}
