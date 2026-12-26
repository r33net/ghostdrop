<img src="docs/logo.svg" width="96" height="96" alt="ghostdrop Logo">

# ghostdrop

**DE:** Teile Passwörter, API-Keys und vertrauliche Texte per Einmal-Link, verschlüsselt und ohne Anmeldung. Der Link funktioniert genau einmal. Der Browser verschlüsselt, der Server speichert nur Unlesbares und löscht es beim ersten Abruf. Im Modus „Anfordern“ schützt X-Wing (ML-KEM-768 + X25519) die Übergabe auch gegen spätere Quantencomputer. Für Rückfragen gibt es einen Chat zu zweit, ebenfalls mit X-Wing verschlüsselt und nach dem Beenden spurlos weg.

**EN:** Share passwords, API keys and confidential text through a one-time link, encrypted and without sign-up. The link works exactly once. The browser encrypts, the server stores ciphertext it cannot read and deletes it on the first fetch. In request mode X-Wing (ML-KEM-768 + X25519) also protects the handover against future quantum computers. For questions in between there is a chat for two, also encrypted with X-Wing and gone without a trace once it ends.

Website: [ghostdrop.de](https://ghostdrop.de) · Version 0.5.2 · [Releases](https://github.com/r33net/ghostdrop/releases) · [Docker Hub](https://hub.docker.com/r/r33net/ghostdrop) · [npm](https://www.npmjs.com/package/ghostdrop-cli) · [Deutsch](#deutsch) · [English](#english) · [Docs](https://ghostdrop.de/docs/) · [API](docs/API.md) · [Security](SECURITY.md)

---

## Deutsch

<img src="docs/flow-de.svg" alt="Animierte Zeichnung: Der Browser des Absenders verschlüsselt, der Server speichert nur verschlüsselten Text, der Link mit dem Schlüssel geht direkt an den Empfänger, dessen Browser entschlüsselt, und der Server löscht seine Kopie" width="620">

### Schnellstart

- **Benutzen:** [ghostdrop.de](https://ghostdrop.de) öffnen, Geheimnis eingeben, Link weitergeben.
- **Selbst betreiben, zum Ausprobieren:**
  ```sh
  docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
    -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
  ```
  Danach `http://localhost:8080` öffnen. Für den Betrieb mit HTTPS siehe
  [Installation mit Docker](#installation-mit-docker).
- **Aus dem Terminal:**
  ```sh
  npm install -g ghostdrop-cli
  echo -n "hunter2" | ghostdrop send
  ```

Inhalt: [Wovor ghostdrop schützt](#wovor-ghostdrop-schützt) ·
[So funktioniert es](#so-funktioniert-es) ·
Installation mit [Docker](#installation-mit-docker), [PHP](#installation-mit-php) ·
[Kommandozeile](#kommandozeile) ·
[Schutz vor Missbrauch](#schutz-vor-missbrauch) ·
[Entwicklung](#entwicklung) · [API](#api) · [Lizenz](#lizenz)

ghostdrop hat drei Modi:

- **Senden.** Du gibst das Geheimnis ein und bekommst einen Einmal-Link. Der
  Schlüssel steht im Teil des Links hinter dem `#`. Diesen Teil schicken
  Browser nicht an den Server. Im Standard erzeugt ghostdrop dazu ein
  Passwort, das du getrennt weitergibst. Du kannst auch ein eigenes setzen
  oder ohne Passwort senden. Eine Lesebestätigung zeigt dir, ob und wann der
  Empfänger das Geheimnis abgerufen hat.
- **Anfordern.** Wer das Geheimnis braucht, erzeugt einen Anfrage-Link. Darin
  stehen nur eine Kennung und der Fingerprint eines öffentlichen Schlüssels.
  Mitlesen ist also zwecklos. Die Antwort verschlüsselt der Absender mit
  X-Wing (ML-KEM-768 und X25519), öffnen kann sie nur der Browser, der die
  Anfrage erstellt hat.
- **Chat.** Zwei Personen schreiben sich, solange beide die Seite offen
  haben. Der Link funktioniert einmal. Danach vergleicht ihr einen
  sechsstelligen Prüfcode, zum Beispiel am Telefon, und erst dann öffnet sich
  der Chat. Den Schlüssel tauschen die Browser mit X-Wing aus. Der Server hält
  jede Nachricht nur, bis die andere Seite sie abgeholt hat. „Beenden“ oder
  das Schließen der Seite löscht alles, ebenso zehn Minuten ohne Nachricht.
  Links in Nachrichten sind nicht anklickbar, damit der Chat kein Weg für
  Phishing wird.

Unter **Status** siehst du alles, was du in diesem Browser gesendet oder
angefordert hast: ob ein Link abgerufen wurde, ob eine Antwort zum Abholen
bereitliegt, und du kannst ein ungelesenes Geheimnis zurückrufen. Eine
Notiz für dich macht die Einträge erkennbar. Sie bleibt im Browser und geht
nicht an den Server.

Längere Texte wie eine Konfigurationsdatei lädst du mit **Textdatei laden**
oder ziehst sie ins Feld. Der Empfänger kann das Geheimnis mit **Als Datei
speichern** herunterladen. Wie groß ein Geheimnis sein darf, legt der Server
fest (Standard 64 KB, `max_text_bytes`).

Der Anfordern-Modus unterscheidet ghostdrop von den meisten Werkzeugen dieser
Art: Die Übergabe bleibt auch dann vertraulich, wenn jemand den Verkehr heute
mitschneidet und später einen Quantencomputer hat.

Ohne Konten, ohne Cookies, ohne fremde Skripte. Die Oberfläche gibt es auf
Deutsch und Englisch. Der Server ist ein PHP-Backend (`api/`): Es läuft auf
jedem Webspace mit PHP, speichert in Dateien und braucht keine Datenbank und
keinen Build-Schritt. Fertig verpackt gibt es ihn als Docker-Image.

<p>
  <img src="docs/send-de.png" alt="Senden: Einmal-Link und erzeugtes Passwort" width="290" align="top">
  <img src="docs/request-de.png" alt="Status: gesendetes Geheimnis mit Notiz und die geöffnete Antwort auf eine Anfrage" width="290" align="top">
  <img src="docs/chat-de.png" alt="Chat: Prüfcode oben, drei verschlüsselte Nachrichten" width="290" align="top">
</p>

### Wovor ghostdrop schützt

| Angreifer | Senden | Anfordern |
|---|---|---|
| Liest die Festplatte oder die Backups des Servers | sieht verschlüsselten Text und Ablaufzeiten | sieht verschlüsselten Text, öffentliche Schlüssel und Ablaufzeiten |
| Liest den Link unterwegs mit (Mail, Chat) | mit Passwort (Standard): kann den Blob abrufen und damit verbrauchen, aber nicht lesen. Ohne Passwort: kann das Geheimnis lesen. In beiden Fällen findet der Empfänger es nicht mehr vor, und die Lesebestätigung zeigt den Abruf | erfährt nichts, im Link steht kein Schlüssel |
| Schneidet heute mit und hat später einen Quantencomputer | der Schlüssel reist im Link, es kommt also darauf an, wie du den Link verschickt hast | X-Wing hält die Antwort vertraulich |
| Link-Vorschauen und Mail-Scanner, die den Link öffnen | verbrauchen ihn nicht, erst ein Klick ruft das Geheimnis ab | nicht betroffen |
| Betreibt den Server und tauscht den öffentlichen Schlüssel einer Anfrage aus | trifft nicht zu | der Browser des Absenders vergleicht den Schlüssel mit dem Fingerprint im Link und bricht ab |

Grenzen, die du kennen solltest:

- Ein Betreiber, der verändertes JavaScript ausliefert, kann alles lesen. Das
  gilt für jede Webseite, die im Browser verschlüsselt. Vertraust du dem
  Betreiber nicht, dann betreib eine eigene Kopie.
- Wer den Anfrage-Link verändern kann, bevor er beim Absender ankommt, kann
  einen eigenen Link unterschieben. Vergleicht den Prüfcode am Telefon, wenn es
  darauf ankommt.
- Der private Schlüssel einer Anfrage liegt unverschlüsselt im lokalen Speicher
  des Browsers, bis die Antwort geöffnet ist. Wer die Browserdaten löscht,
  verliert ihn und damit die Antwort.
- Ein schwaches eigenes Passwort schützt wenig: Wer den Link hat, kann den
  Blob abrufen und Passwörter offline durchprobieren. Das erzeugte Passwort
  ist dafür lang genug.
- Die Lesebestätigung sagt, dass jemand abgerufen hat, aber nicht wer.
- ghostdrop ist nicht unabhängig geprüft, siehe [SECURITY.md](SECURITY.md).

### So funktioniert es

**Senden**

1. Der Browser erzeugt einen zufälligen 256-Bit-Schlüssel für den Link.
2. Daraus leitet er mit HKDF-SHA-256 den AES-Schlüssel ab. Mit Passwort geht
   PBKDF2-HMAC-SHA-256 über das Passwort als HKDF-Salt ein (600.000 Runden,
   zufälliges Salt mit 16 Bytes). Der Empfänger braucht dann Link und Passwort.
3. Er füllt den Text auf ein Vielfaches von 256 Bytes auf, damit der Server ein
   kurzes Passwort nicht von einem langen Schlüssel unterscheiden kann, und
   verschlüsselt mit AES-256-GCM.
4. Der Server speichert den Blob unter einer zufälligen Kennung mit Ablaufzeit.
5. Der Link lautet `https://host/#s/<Kennung>/<Schlüssel>`.
6. Die Seite des Empfängers fragt zuerst nur, ob es das Geheimnis noch gibt.
   Nach einem Klick holt sie den Blob, der Server löscht ihn im selben Schritt,
   und der Browser entschlüsselt.
7. Für die Lesebestätigung erzeugt der Browser des Absenders ein zufälliges
   Token und gibt dem Server dessen Hash mit. Beim Abruf merkt sich der Server
   den Zeitpunkt. Mit dem Token fragt der Absender später den Stand ab:
   wartet, abgerufen oder ungelesen abgelaufen.

Das automatisch erzeugte Passwort hat 16 Zeichen in vier Gruppen aus einem
Alphabet ohne verwechselbare Zeichen (kein i, l, o, 0, 1), rund 79 Bit.

**Anfordern**

<img src="docs/flow-request-de.svg" alt="Animierte Zeichnung: Dein Browser legt den öffentlichen Schlüssel auf den Server, du schickst den Anfrage-Link, der Absender verschlüsselt seine Antwort mit deinem Schlüssel, du holst sie ab und der Server löscht sie" width="620">

1. Der Browser des Empfängers erzeugt ein X-Wing-Schlüsselpaar und ein
   zufälliges Token. Privaten Schlüssel und Token behält er. An den Server
   gehen der öffentliche Schlüssel und der Hash des Tokens.
2. Der Link lautet `https://host/#r/<Kennung>/<Fingerprint>`. Der Fingerprint
   sind die ersten 128 Bit von SHA-256 über den öffentlichen Schlüssel.
3. Der Browser des Absenders lädt den öffentlichen Schlüssel, prüft ihn gegen
   den Fingerprint, kapselt ein gemeinsames Geheimnis und verschlüsselt den
   Text mit AES-256-GCM. Jede Anfrage nimmt nur eine Antwort an.
4. Der Browser des Empfängers legt das Token vor und holt die Antwort ab. Der
   Server löscht Anfrage und Antwort, der Browser entschlüsselt mit dem
   privaten Schlüssel und verwirft ihn danach.

**Chat**

<img src="docs/flow-chat-de.svg" alt="Animierte Zeichnung: Schlüssel auf den Server, Link an das Gegenüber, Schlüsselaustausch über den Server, gleicher Prüfcode auf beiden Seiten, Nachrichten gehen durch und nichts bleibt liegen" width="620">

1. Der Browser von A erzeugt ein X-Wing-Schlüsselpaar, eine Zufallszahl
   `nA` und ein Token. An den Server gehen der öffentliche Schlüssel,
   SHA-256(`nA`) als Festlegung und der Hash des Tokens.
2. Der Link lautet `https://host/#c/<Kennung>/<Fingerprint>`, wie beim
   Anfordern. Er funktioniert einmal.
3. Der Browser von B prüft den öffentlichen Schlüssel gegen den Fingerprint,
   kapselt ein gemeinsames Geheimnis und schickt Kapsel und eigene
   Zufallszahl `nB`.
4. Erst danach legt A `nA` offen. Weil A sich vorher festgelegt hat, kann
   niemand den Prüfcode in eine gewünschte Richtung drehen.
5. Aus dem gemeinsamen Geheimnis leiten beide mit HKDF-SHA-256 je einen
   AES-Schlüssel pro Richtung ab, Salz ist SHA-256 über Schlüssel, Kapsel,
   `nA` und `nB`. Der Prüfcode sind sechs Ziffern aus demselben Hash. Sitzt
   jemand dazwischen, sehen beide Seiten verschiedene Codes.
6. Nachrichten sind mit AES-256-GCM verschlüsselt und fortlaufend nummeriert.
   Wiederholte, ausgelassene oder zurückgespiegelte Nachrichten lehnt der
   Browser ab.
7. Beide Seiten fragen jede Sekunde beim Server nach. Wer zwei Minuten nicht
   fragt, beendet den Chat, ebenso zehn Minuten ohne Nachricht. In der
   letzten Minute zeigt die Seite einen Countdown. Nach spätestens vier
   Stunden ist Schluss, auf das Beitreten wartet der Server 15 Minuten.
8. Damit niemand den Server als Durchreiche für eigene Programme nutzt,
   gelten feste Grenzen: höchstens 4 KB pro Nachricht, 30 Nachrichten pro
   Seite und Minute, rund 2 MB pro Chat und zehn neue Chats pro Client und
   Stunde.

Der Server besitzt keinen Schlüssel, mit dem sich etwas entschlüsseln ließe.
Er schreibt keine Logs. Für die Lesebestätigung hält er den Zeitpunkt des
Abrufs fest, sonst nichts über den Abrufenden. IP-Adressen hält er nur für das Rate-Limit fest, als
Hash mit einem Schlüssel, den er nach Ablauf der Stunde löscht.

### Installation mit Docker

Das Image [`r33net/ghostdrop`](https://hub.docker.com/r/r33net/ghostdrop)
liegt auf Docker Hub und als `ghcr.io/r33net/ghostdrop` bei GitHub (amd64 und
arm64, 30 bis 45 MB, Alpine, Apache und PHP). Zum Ausprobieren auf dem eigenen
Rechner:

```sh
docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
  -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
# http://localhost:8080
```

Für den Betrieb übernimmt ein Reverse Proxy davor HTTPS. Drei Compose-Dateien
liegen bei:

| Datei | Für |
|---|---|
| `docker/compose.traefik.yml` | Server mit freien Ports 80/443, Traefik holt das Let's-Encrypt-Zertifikat |
| `docker/compose.nginx.yml` | dasselbe mit nginx-proxy und acme-companion |
| `docker/compose.proxy.yml` | hinter einem vorhandenen Proxy (nginx, NPM, Caddy, Cloudflare Tunnel), lauscht auf 127.0.0.1:8080 |

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.traefik.yml
curl -fsSL -o .env https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/.env.example
nano .env                                  # GHOSTDROP_DOMAIN und ACME_EMAIL setzen
docker compose -f compose.traefik.yml up -d
```

Schritt-für-Schritt-Anleitung, alle Einstellungen und Fehlersuche:
[`docker/README.md`](docker/README.md).

### Installation mit PHP

Voraussetzungen: PHP 8.1 oder neuer mit Schreibrecht auf einen Ordner, HTTPS.
WebCrypto arbeitet nur auf HTTPS-Seiten (und auf `localhost`).

**Alles auf einem Host**

Am schnellsten geht es mit dem Download: Lade `ghostdrop-<Version>.zip` vom
[neuesten Release](https://github.com/r33net/ghostdrop/releases/latest), entpack es und lade den Inhalt des Ordners in dein
Web-Verzeichnis. Seite und `api/` liegen darin schon richtig, weiter mit
Schritt 3. Aus einem Klon des Repos:

1. Kopier den Inhalt von `public/` in den Ordner, der ghostdrop ausliefern soll.
2. Kopier den Ordner `api/` in denselben Ordner, sodass die API unter `…/api/`
   antwortet.
3. Kopier `api/config.sample.php` nach `api/config.php` und setz `data_dir` auf
   einen Ordner außerhalb des Web-Verzeichnisses, in den PHP schreiben darf.
4. Öffne die Seite und schick dir selbst ein Geheimnis.

**Seite und API auf verschiedenen Hosts** (zum Beispiel ein statischer Host für die Seite)

1. Leg `public/` auf den statischen Host und `api/` auf den PHP-Host.
2. Trag in `public/config.js` bei `api` die volle Adresse der API ein.
3. Ergänze in `public/index.html` und `public/_headers` den Origin der API bei
   `connect-src` in der Content Security Policy.
4. Trag in `api/config.php` den Origin der Seite bei `allowed_origins` ein.

**Einstellungen** (`api/config.php`)

| Schlüssel | Standard | Bedeutung |
|---|---|---|
| `data_dir` | `api/data` | Ordner für die verschlüsselten Blobs |
| `allowed_origins` | `[]` | Origins, die die API aus dem Browser aufrufen dürfen |
| `ttl_options` | 1 Stunde, 1 Tag, 7 Tage | wählbare Gültigkeiten in Sekunden |
| `max_text_bytes` | 65536 | größtes Geheimnis in Bytes; die Grenzen für die gespeicherten Blobs (`max_secret_blob`, `max_answer_blob`) folgen daraus und lassen sich bei Bedarf einzeln setzen. `post_max_size` in PHP muss größer sein als der größte Blob |
| `pow_bits` | 16 | Proof of Work für schreibende Anfragen, 0 schaltet ihn ab |
| `rate_limits` | 30 schreibend, 300 lesend, 10 Chats | Anfragen pro Client und Stunde, 0 schaltet ein Limit ab. `chat` zählt neue Chats zusätzlich zu den schreibenden Anfragen |
| `receipt_days` | 7 | so viele Tage nach Ablauf eines Geheimnisses bleibt die Lesebestätigung abrufbar |
| `ip_header` | `null` | `$_SERVER`-Schlüssel mit der Client-Adresse hinter einem Reverse Proxy |

`public/config.js` kennt außerdem `support`, `imprint` und `privacy`: Links
für die Fußzeile. `support` zeigt „Unterstützen“, zum Beispiel mit deiner Seite
bei Buy Me a Coffee. Bleibt ein Wert leer, fehlt der Link.

**Header**

`public/index.html` bringt eine Content Security Policy als Meta-Tag mit.
Hosts, die `public/_headers` lesen (zum Beispiel Netlify), senden sie
zusätzlich als Header zusammen mit `frame-ancestors 'none'`. Auf Apache oder
nginx setzt du die Header aus dieser Datei selbst.

`api/.htaccess` lässt Apache nur `index.php` ausliefern. Auf nginx sperrst du
den Rest des Ordners so:

```nginx
location ~ ^/api/(?!(index\.php)?$) { return 404; }
```

Liegt ghostdrop in einem Unterordner, gehört der mit in das Muster, zum
Beispiel `^/ghostdrop/api/`. Am sichersten liegt `data_dir` außerhalb des
Webordners.

ghostdrop schreibt keine Logs, dein Webserver meist schon: Adresse, Uhrzeit
und die ID aus der URL. Schalt sein Zugriffsprotokoll für ghostdrop ab
(nginx: `access_log off;`).

**Aufräumen**

Die API entfernt abgelaufene Einträge von Zeit zu Zeit selbst. Soll das
pünktlich geschehen, ruf das Aufräum-Skript per Cron auf:

```
*/15 * * * * php /pfad/zu/api/cleanup.php
```

Der Cronjob muss unter dem Benutzer des Webservers laufen, sonst kommt er
nicht an den Datenordner und meldet einen Fehler.

Im Datenordner legt die API je Art einen Unterordner an (`secrets/`,
`requests/`, `answers/`, `receipts/`, `chats/`) und dazu `locks/` mit 256
festen Sperrdateien: Alle Schritte zu einer ID laufen unter derselben Sperre.
Jeder Eintrag wird erst vollständig in eine `.tmp`-Datei geschrieben und dann
umbenannt. Übrig gebliebene `.tmp`-Dateien räumt das Skript nach einer Minute
weg. `test_hooks` in `config.php` ist nur für die Tests und bleibt auf einem
echten Server aus.

**Aktualisieren und zurück:** `locks/` kam mit 0.5.0 dazu. Die Datensätze
blieben gleich, eine Migration gibt es nicht. Lade die neuen Dateien
in einen Ordner daneben und benenn ihn dann um. So arbeitet nie `index.php` der
einen Version mit `lib.php` der anderen. Eine ältere Version läuft mit
denselben Daten weiter. Vor 0.5.0 gab es `locks/` und `chats/` nicht: Lösch
beide nach einem Rückweg, denn die alte Version räumt sie nicht auf.

### Kommandozeile

Dasselbe aus dem Terminal und aus Skripten, mit derselben Krypto-Datei wie die
Seite. Braucht Node.js 20 oder neuer und lädt keine weiteren Pakete nach.

```sh
npm install -g ghostdrop-cli               # macht den Befehl "ghostdrop" verfügbar
echo -n "hunter2" | ghostdrop send         # Link und Passwort ausgeben
ghostdrop open 'https://ghostdrop.de/#s/…' # abrufen und entschlüsseln
ghostdrop request --note "PSK Partner X"   # Anfrage-Link erzeugen
ghostdrop collect                          # Antworten abholen
```

Das Geheimnis kommt über die Standardeingabe, aus `--file` oder aus einer
verdeckten Eingabe, nie als Argument. `--notify` postet den Link (nie das
Passwort) an den Webhook in `GHOSTDROP_WEBHOOK`, zum Beispiel für Slack.
`GHOSTDROP_SERVER` oder `--server` wählt eine eigene Instanz. Alle Befehle und
Optionen: `ghostdrop --help` und die
[Doku zur Kommandozeile](https://ghostdrop.de/docs/cli/). Ohne Installation
geht es mit `npx ghostdrop-cli send`, aus einem Klon des Repos mit `npm link`.
Den Chat gibt es bisher nur im Browser.

### Schutz vor Missbrauch

ghostdrop nimmt nur Text an, im Standard höchstens 64 KB, und hält ein
Geheimnis im Standard höchstens sieben Tage, die Lesebestätigung danach noch
einmal sieben. Schreibende Anfragen brauchen einen Proof of
Work, der einen Browser den Bruchteil einer Sekunde kostet, und jeder Client
hat eine begrenzte Zahl von Anfragen pro Stunde. Ein Captcha gibt es nicht,
weil ein Captcha-Skript von einem fremden Server das Geheimnis aus der Seite
lesen könnte.

### Entwicklung

```sh
npm ci            # esbuild und die festgelegten noble-Pakete
npm test          # Krypto-, CLI- und API-Tests
npm run dev       # Seite und PHP-API auf http://127.0.0.1:8080
npm run build:docs  # animierte Zeichnungen für dieses README neu erzeugen (Senden, Anfordern, Chat)
```

`public/js/vendor/noble.js` ist ein Bündel aus `@noble/post-quantum` und
dessen Abhängigkeiten. `npm run build:vendor` baut es aus den Versionen, die
`package-lock.json` festlegt. Der SHA-256 des Bündels steht in
`public/js/vendor/noble.sha256`. Die CI baut es nach `npm ci` neu und bricht
ab, wenn es nicht Byte für Byte dem eingecheckten entspricht.

Abläufe, die einen echten Browser brauchen (voller Speicher, Linkwechsel,
Chat nach Sendefehler, Statusprüfung), prüfen die Playwright-Skripte in
`tests/browser/`, siehe [tests/browser/README.md](tests/browser/README.md).

Aufbau:

```
public/               das Tool: index.html, css/, js/, config.js. Mehr braucht eine Installation nicht
public/js/crypto.js   gesamte Ver- und Entschlüsselung
public/js/vendor/     gebündelte noble-Bibliotheken
api/                  PHP-Backend: index.php (Routen), lib.php (Speicher, Limits)
worker/               Backend der Instanz ghostdrop.de, mit denselben Tests wie api/; keine Anleitung zum Selbstbetrieb
cli/                  Kommandozeile, als ghostdrop-cli auf npm; README.md ist der Text der npm-Seite
docker/               Dockerfile, drei Compose-Dateien, Anleitung, Text für Docker Hub (DOCKERHUB.md)
docs/                 API-Referenz, animierte Zeichnungen, Screenshots
tests/                node --test; tests/browser/ Playwright-Skripte für den Browser
scripts/              Vendor-Build, Zeichnung fürs README, Router für den lokalen Testserver, Release-Skripte
```

Docker-Image und Download enthalten nur `public/` und `api/`. Die Doku steht
auf [ghostdrop.de](https://ghostdrop.de/docs/) und gehört nicht zu diesem
Repo.

Eigene oder geänderte Texte der Oberfläche: Ein klassisches Skript, das vor
`js/app.js` lädt, setzt `GHOSTDROP_TEXTS = { de: {…}, en: {…} }`. Die Schlüssel
stehen in `public/js/i18n.js`.

GitHub Actions (`.github/workflows/`) führt bei jedem Push die Tests aus, baut
das Image und prüft es mit Trivy. Ein Tag wie `v0.1.0`, passend zur Version in
`package.json`, veröffentlicht das Image für amd64 und arm64 auf Docker Hub und
GHCR, die Kommandozeile als `ghostdrop-cli` auf npm (ohne Token, über Trusted
Publishing) und
hängt den Download für PHP-Hosts an das GitHub-Release. Freigaben laufen
nacheinander: Zuerst geht die Version unter ihrem eigenen Tag raus, danach
prüft `scripts/release-floating.sh` die Tags erneut und verschiebt `0.x` und
`latest` nur, wenn sie dann noch die neueste ist. Mit dem
Repository-Secret `SLACK_WEBHOOK_URL` meldet `notify.yml` Pushes, Pull Requests,
Releases und fehlgeschlagene Läufe an Slack.

### API

Ein Einstieg, `api/index.php?a=<Aktion>` oder kurz `api/?a=<Aktion>`. Beide
Backends verhalten sich gleich, dieselben Tests prüfen beide. POST-Inhalte und
alle Antworten sind JSON. Die vollständige Referenz mit Beispielen, Fehlercodes und den
Blob-Formaten steht in [docs/API.md](docs/API.md) (auf Englisch).

| Aktion | Methode | Zweck |
|---|---|---|
| `info` | GET | Grenzen und Gültigkeiten |
| `challenge` | GET | Proof-of-Work-Aufgabe für die nächste schreibende Anfrage |
| `secret.create` | POST | verschlüsseltes Geheimnis ablegen |
| `secret.status` | GET | gibt es das Geheimnis noch, ohne es zu verbrauchen |
| `secret.take` | POST | Geheimnis ausliefern und löschen |
| `secret.receipt` | POST | Lesebestätigung: wartet, abgerufen oder abgelaufen |
| `secret.revoke` | POST | ungelesenes Geheimnis vorzeitig löschen (für den Absender) |
| `request.create` | POST | öffentlichen Schlüssel einer Anfrage ablegen |
| `request.get` | GET | öffentlicher Schlüssel und ob die Anfrage beantwortet ist |
| `request.answer` | POST | verschlüsselte Antwort ablegen, geht einmal |
| `request.collect` | POST | Antwort ausliefern, Anfrage und Antwort löschen |
| `request.cancel` | POST | Anfrage zurückziehen |
| `chat.open` | POST | Chat beginnen: öffentlicher Schlüssel, Commitment |
| `chat.get` | GET | Schlüssel und Commitment für die zweite Person |
| `chat.join` | POST | zweite Person: KEM-Ciphertext und Nonce, geht einmal |
| `chat.poll` | POST | Zustand, Werte der Gegenseite, wartende Nachrichten |
| `chat.reveal` | POST | erste Person: die Nonce hinter dem Commitment |
| `chat.send` | POST | eine verschlüsselte Nachricht |
| `chat.end` | POST | Chat beenden und alles löschen |

Der Beleg-Status `revoked` kommt dazu, wenn ein Geheimnis vorzeitig gelöscht wurde. Alle Einzelheiten stehen in `docs/API.md`.

### Dank

Die Post-Quanten-Teile stammen aus
[noble-post-quantum](https://github.com/paulmillr/noble-post-quantum) von Paul
Miller (MIT).

### Lizenz

Apache-2.0, siehe [LICENSE](LICENSE) und [NOTICE](NOTICE). ghostdrop kommt von
[r33net.de](https://www.r33net.de/). Betreibst du es irgendwo, freut sich der
Autor über einen Link in der Fußzeile.

---

## English

<img src="docs/flow-en.svg" alt="Animated drawing: the sender's browser encrypts, the server stores only encrypted text, the link with the key goes directly to the recipient, whose browser decrypts, and the server deletes its copy" width="620">

### Quick start

- **Use it:** open [ghostdrop.de](https://ghostdrop.de), enter the secret, pass on the link.
- **Run it yourself, to try it:**
  ```sh
  docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
    -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
  ```
  Then open `http://localhost:8080`. For production with HTTPS see
  [Install with Docker](#install-with-docker).
- **From the terminal:**
  ```sh
  npm install -g ghostdrop-cli
  echo -n "hunter2" | ghostdrop send
  ```

Contents: [What ghostdrop protects against](#what-ghostdrop-protects-against) ·
[How it works](#how-it-works) ·
install with [Docker](#install-with-docker), [PHP](#install-with-php) ·
[Command line](#command-line) ·
[Abuse protection](#abuse-protection) ·
[Development](#development) · [API](#api-1) · [License](#license)

ghostdrop has three modes:

- **Send.** You type the secret and get a one-time link. The key sits in the
  part of the link behind the `#`, which browsers do not send to the server.
  By default ghostdrop also generates a password that you pass on separately.
  You can set your own instead or send without one. A read receipt shows
  whether and when the recipient fetched the secret.
- **Request.** The person who needs the secret creates a request link. It
  holds an id and the fingerprint of a public key, so intercepting it is
  pointless. The sender encrypts the answer with X-Wing (ML-KEM-768 plus
  X25519) and only the browser that created the request can open it.
- **Chat.** Two people write to each other while both keep the page open.
  The link works once. Then you compare a six-digit check code, on the phone
  for example, and only then does the chat open. The browsers exchange the
  key with X-Wing. The server keeps each message only until the other side
  has fetched it. "End" or closing the page deletes everything. Links in messages
  are not clickable, so the chat does not become a way in for phishing.
  Ten minutes without a message end the chat as well.

**Status** lists everything you sent or requested in this browser: whether a
link has been fetched, whether an answer is waiting, and you can revoke a
secret nobody has read yet. A note to yourself makes the entries easy to tell
apart. It stays in the browser and never goes to the server.

For longer texts such as a configuration file, use **Load text file** or drop
the file on the field. The recipient can download the secret with **Save as
file**. The server sets how large a secret may be (64 KB by default,
`max_text_bytes`).

Request mode sets ghostdrop apart from most tools of this kind: the handover
stays confidential even if someone records the traffic today and owns a
quantum computer later.

No accounts, no cookies, no third-party scripts. German and English user
interface. The server is a PHP backend (`api/`): it runs on any web space with
PHP, stores in files and needs no database and no build step. A ready-made
Docker image packs it.

<p>
  <img src="docs/send-en.png" alt="Send: one-time link and generated password" width="290" align="top">
  <img src="docs/request-en.png" alt="Status: sent secret with a note and the opened answer to a request" width="290" align="top">
  <img src="docs/chat-en.png" alt="Chat: check code at the top, three encrypted messages" width="290" align="top">
</p>

### What ghostdrop protects against

| Attacker | Send mode | Request mode |
|---|---|---|
| Reads the server's disk or backups | sees ciphertext and expiry times | sees ciphertext, public keys and expiry times |
| Reads the link on its way (mail, chat) | with a password (default): can fetch the blob and so use it up, but cannot read it. Without a password: can read the secret. Either way the recipient finds it gone and the read receipt shows the fetch | learns nothing, the link holds no key |
| Records traffic today, owns a quantum computer later | the key travels in the link, so this depends on how you sent the link | X-Wing keeps the answer confidential |
| Link previews and mail scanners that open the link | do not use it up, the secret is only fetched after a click | not affected |
| Runs the server and swaps the public key of a request | not applicable | the sender's browser compares the key with the fingerprint in the link and refuses |

Limits you should know:

- An operator who serves changed JavaScript can read everything. That holds
  for every web page that encrypts in the browser. If you do not trust the
  operator, run your own copy.
- Someone who can change the request link before it reaches the sender can
  put in a link of their own. Compare the check code on the phone when it
  matters.
- The private key of a request sits unencrypted in the browser's local
  storage until the answer has been opened. Clearing the browser data loses
  it, and the answer with it.
- A weak password of your own protects little: someone who has the link can
  fetch the blob and try passwords offline. The generated password is long
  enough for that.
- The read receipt tells you that someone fetched the secret, not who.
- ghostdrop has not been audited. See [SECURITY.md](SECURITY.md).

### How it works

**Send mode**

1. The browser creates a random 256-bit link key.
2. It derives the AES key with HKDF-SHA-256. With a password, the HKDF salt is
   PBKDF2-HMAC-SHA-256 of the password (600,000 iterations, random 16-byte
   salt). The recipient then needs both the link and the password.
3. It pads the text to a multiple of 256 bytes, so the server cannot tell a
   short password from a long key, and encrypts with AES-256-GCM.
4. The server stores the blob under a random id with an expiry time.
5. The link is `https://host/#s/<id>/<link key>`.
6. The recipient's page first asks whether the secret exists. After a click it
   fetches the blob, the server deletes it in the same step, and the browser
   decrypts.
7. For the read receipt the sender's browser creates a random token and gives
   the server its hash. On the fetch the server notes the time. With the token
   the sender later asks for the state: waiting, fetched or expired unread.

The generated password has 16 characters in four groups from an alphabet
without look-alike characters (no i, l, o, 0, 1), about 79 bits.

**Request mode**

<img src="docs/flow-request-en.svg" alt="Animated drawing: your browser puts the public key on the server, you send the request link, the sender encrypts the answer with your key, you collect it and the server deletes it" width="620">

1. The recipient's browser creates an X-Wing key pair and a random token. It
   keeps the private key and the token and sends the public key and the hash
   of the token to the server.
2. The link is `https://host/#r/<id>/<fingerprint>`. The fingerprint is the
   first 128 bits of SHA-256 over the public key.
3. The sender's browser loads the public key, checks it against the
   fingerprint, encapsulates a shared secret and encrypts the text with
   AES-256-GCM. Each request takes one answer.
4. The recipient's browser presents the token to collect the answer. The server
   deletes request and answer, the browser decrypts with the private key and
   then forgets it.

**Chat**

<img src="docs/flow-chat-en.svg" alt="Animated drawing: key to the server, link to the other side, key exchange through the server, the same check code on both sides, messages pass through and nothing stays behind" width="620">

1. A's browser creates an X-Wing key pair, a random value `nA` and a token.
   The server gets the public key, SHA-256(`nA`) as a commitment and the
   hash of the token.
2. The link is `https://host/#c/<id>/<fingerprint>`, as in request mode. It
   works once.
3. B's browser checks the public key against the fingerprint, encapsulates a
   shared secret and sends the ciphertext and its own random value `nB`.
4. Only then does A reveal `nA`. Because A committed to it first, nobody can
   steer the check code.
5. Both derive one AES key per direction from the shared secret with
   HKDF-SHA-256; the salt is SHA-256 over key, ciphertext, `nA` and `nB`. The
   check code is six digits from the same hash. With someone in between, the
   two sides see different codes.
6. Messages are encrypted with AES-256-GCM and numbered in order. The browser
   refuses repeated, skipped or reflected messages.
7. Both sides poll the server every second. A side that does not poll for two
   minutes ends the chat, and so do ten minutes without a message. In the
   last minute the page shows a countdown. A chat ends after four hours at
   the latest; the server waits 15 minutes for the second person to join.
8. So that nobody uses the server as a relay for their own programs, fixed
   limits apply: at most 4 KB per message, 30 messages per side and minute,
   about 2 MB per chat and ten new chats per client and hour.

The server holds no key that could decrypt anything. For the read receipt it
keeps the time of the fetch and nothing else about who fetched. It writes no logs and
keeps IP addresses only for the rate limit, as a hash with a key that it
deletes when the hour is over.

### Install with Docker

The image [`r33net/ghostdrop`](https://hub.docker.com/r/r33net/ghostdrop) is
on Docker Hub and as `ghcr.io/r33net/ghostdrop` on GitHub (amd64 and arm64,
30 to 45 MB, Alpine, Apache and PHP). To try it on your own machine:

```sh
docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
  -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
# http://localhost:8080
```

In production a reverse proxy in front handles HTTPS. Three compose files
come with it:

| File | For |
|---|---|
| `docker/compose.traefik.yml` | a server with ports 80/443 free, Traefik fetches the Let's Encrypt certificate |
| `docker/compose.nginx.yml` | the same with nginx-proxy and acme-companion |
| `docker/compose.proxy.yml` | behind a proxy you already run (nginx, NPM, Caddy, Cloudflare Tunnel), listens on 127.0.0.1:8080 |

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.traefik.yml
curl -fsSL -o .env https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/.env.example
nano .env                                  # set GHOSTDROP_DOMAIN and ACME_EMAIL
docker compose -f compose.traefik.yml up -d
```

Step-by-step guide, all settings and troubleshooting:
[`docker/README.md`](docker/README.md).

### Install with PHP

Requirements: PHP 8.1 or newer with write access to one folder, HTTPS.
WebCrypto only works on HTTPS pages (and on `localhost`).

**Everything on one host**

The download is the quickest way: get `ghostdrop-<version>.zip` from the
[latest release](https://github.com/r33net/ghostdrop/releases/latest), unpack it and upload the contents of the folder to
your web directory. Page and `api/` are already in place there; continue with
step 3. From a clone of the repository:

1. Copy the contents of `public/` into the folder that should serve ghostdrop.
2. Copy the folder `api/` into that same folder, so that the API answers at
   `…/api/`.
3. Copy `api/config.sample.php` to `api/config.php` and set `data_dir` to a
   folder outside the web root that PHP may write to.
4. Open the page and send yourself a secret.

**Page and API on different hosts** (for example a static host for the page)

1. Deploy `public/` on the static host and `api/` on the PHP host.
2. In `public/config.js` set `api` to the full address of the API.
3. In `public/index.html` and `public/_headers` add the API's origin to
   `connect-src` in the Content Security Policy.
4. In `api/config.php` add the page's origin to `allowed_origins`.

**Settings** (`api/config.php`)

| Key | Default | Meaning |
|---|---|---|
| `data_dir` | `api/data` | Folder for the encrypted blobs |
| `allowed_origins` | `[]` | Origins that may call the API from the browser |
| `ttl_options` | 1 hour, 1 day, 7 days | Lifetimes a client may choose, in seconds |
| `max_text_bytes` | 65536 | Largest secret in bytes; the limits for the stored blobs (`max_secret_blob`, `max_answer_blob`) follow from it and can be set on their own if needed. PHP's `post_max_size` must be larger than the biggest blob |
| `pow_bits` | 16 | Proof of work for write requests, 0 turns it off |
| `rate_limits` | 30 writes, 300 reads, 10 chats | Requests per client and hour, 0 turns a limit off. `chat` counts new chats on top of the writes |
| `receipt_days` | 7 | days after a secret's expiry during which the read receipt can still be asked for |
| `ip_header` | `null` | `$_SERVER` key with the client address behind a reverse proxy |

`public/config.js` also takes `support`, `imprint` and `privacy`: links for the
footer. `support` shows “Support”, for example with your Buy Me a Coffee page.
An empty value hides the link.

**Headers**

`public/index.html` carries a Content Security Policy as a meta tag. Hosts
that read `public/_headers` (Netlify, for example) also send it as a
header together with `frame-ancestors 'none'`. On Apache or nginx set the
headers from that file yourself.

`api/.htaccess` lets Apache serve `index.php` only. On nginx block the rest of
the folder:

```nginx
location ~ ^/api/(?!(index\.php)?$) { return 404; }
```

If ghostdrop sits in a subfolder, put that into the pattern as well, for
example `^/ghostdrop/api/`. The safest place for `data_dir` is outside the
web folder.

ghostdrop writes no logs, but your web server probably does: address, time and
the id from the URL. Turn its access log off for ghostdrop
(nginx: `access_log off;`).

**Cleanup**

The API removes expired entries now and then while it runs. To have it done
on time, call the cleanup script from cron:

```
*/15 * * * * php /path/to/api/cleanup.php
```

The job has to run as the user of the web server. Otherwise it has no access
to the data folder and reports an error.

In the data folder the API keeps one subfolder per kind (`secrets/`,
`requests/`, `answers/`, `receipts/`, `chats/`) and `locks/` with 256 fixed
lock files: every step on one id runs under the same lock. Each record is
written in full to a `.tmp` file first and then renamed. The cleanup removes
leftover `.tmp` files after a minute. `test_hooks` in `config.php` is for the
tests only and stays off on a real server.

**Updating and going back:** `locks/` came with 0.5.0. The records stayed
the same, there is no migration. Upload the new files to
a folder next to the old one and rename it, so that `index.php` of one version
never runs with `lib.php` of the other. An older version keeps working with the
same data. Before 0.5.0 there was no `locks/` and no `chats/`: delete both
after going back, because the old version does not clean them up.

### Command line

The same from the terminal and from scripts, using the same crypto file as the
page. Needs Node.js 20 or newer and downloads no further packages.

```sh
npm install -g ghostdrop-cli               # makes the command "ghostdrop" available
echo -n "hunter2" | ghostdrop send         # prints link and password
ghostdrop open 'https://ghostdrop.de/#s/…' # fetch and decrypt
ghostdrop request --note "PSK partner X"   # create a request link
ghostdrop collect                          # fetch the answers
```

The secret comes from standard input, from `--file` or from a hidden prompt,
never as an argument. `--notify` posts the link (never the password) to the
webhook in `GHOSTDROP_WEBHOOK`, for example for Slack. `GHOSTDROP_SERVER` or
`--server` picks your own instance. All commands and options:
`ghostdrop --help` and the
[command line docs](https://ghostdrop.de/docs/cli/). Without installing it:
`npx ghostdrop-cli send`; from a clone of the repository: `npm link`.
The chat is available in the browser only for now.

### Abuse protection

ghostdrop takes text only, up to 64 KB by default, and keeps a secret
for seven days at most by default, and its read receipt for another seven. Write requests need a proof of work that costs a
browser a fraction of a second, and each client gets a limited number of
requests per hour. There is no captcha, because a captcha script from another
server could read the secret from the page.

### Development

```sh
npm ci            # esbuild and the pinned noble packages
npm test          # crypto, command line and API tests
npm run dev       # page and PHP API on http://127.0.0.1:8080
npm run build:docs  # rebuild the animated drawings for this README (send, request, chat)
```

`public/js/vendor/noble.js` is a bundle of `@noble/post-quantum` and its
dependencies, built with `npm run build:vendor` from the versions pinned in
`package-lock.json`. The SHA-256 of the bundle is in
`public/js/vendor/noble.sha256`. CI rebuilds it after `npm ci` and fails if it
differs from the committed one in a single byte.

Flows that need a real browser (full storage, switching links, chat after a
failed send, status checks) are covered by the Playwright scripts in
`tests/browser/`, see [tests/browser/README.md](tests/browser/README.md).

Layout:

```
public/            the tool: index.html, css/, js/, config.js. An installation needs nothing else
public/js/crypto.js   all encryption and decryption
public/js/vendor/     bundled noble libraries
docs/              API reference, animated drawings (npm run build:docs), screenshots
api/               PHP backend: index.php (routes), lib.php (storage, limits)
worker/            backend of the ghostdrop.de instance, covered by the same tests as api/; not documented for self-hosting
cli/               command line, on npm as ghostdrop-cli; README.md is the text of the npm page
docker/            Dockerfile, three compose files, instructions, text for Docker Hub (DOCKERHUB.md)
tests/             node --test; tests/browser/ Playwright scripts for the browser
scripts/           vendor build, drawing for the README, router for the local dev server, release scripts
```

The Docker image and the download hold only `public/` and `api/`. The
documentation lives on [ghostdrop.de](https://ghostdrop.de/docs/) and is not
part of this repository.

Your own or changed interface texts: a classic script loaded before
`js/app.js` sets `GHOSTDROP_TEXTS = { de: {…}, en: {…} }`. The keys are in
`public/js/i18n.js`.

GitHub Actions (`.github/workflows/`) runs the tests on every push, builds the
image and scans it with Trivy. A tag like `v0.1.0` that matches the version in
`package.json` publishes the image for amd64 and arm64 to Docker Hub and GHCR, the
command line as `ghostdrop-cli` to npm (no token, through trusted publishing), and attaches the
download for PHP hosts to the GitHub release. Releases run one after the
other: the version goes out under its own tag first, then
`scripts/release-floating.sh` checks the tags again and moves `0.x` and
`latest` only if it is still the newest. With the
repository secret `SLACK_WEBHOOK_URL`, `notify.yml` reports pushes, pull
requests, releases and failed runs to Slack.

### API

One entry point, `api/index.php?a=<action>` or `api/?a=<action>` for short.
Both backends behave the same and the same tests check both. POST bodies and
all answers are JSON. The full reference with examples, error codes and the blob formats is in
[docs/API.md](docs/API.md).

| Action | Method | Purpose |
|---|---|---|
| `info` | GET | limits and lifetimes |
| `challenge` | GET | proof-of-work challenge for the next write |
| `secret.create` | POST | store an encrypted secret |
| `secret.status` | GET | does the secret exist, without using it up |
| `secret.take` | POST | return the secret and delete it |
| `secret.receipt` | POST | read receipt: waiting, fetched or expired |
| `secret.revoke` | POST | delete an unread secret early (for the sender) |
| `request.create` | POST | store the public key of a request |
| `request.get` | GET | public key and whether the request has an answer |
| `request.answer` | POST | store the encrypted answer, works once |
| `request.collect` | POST | return the answer, delete request and answer |
| `request.cancel` | POST | withdraw a request |
| `chat.open` | POST | start a chat: public key, commitment |
| `chat.get` | GET | public key and commitment for the second person |
| `chat.join` | POST | second person: KEM ciphertext and nonce, works once |
| `chat.poll` | POST | state, the peer's values and waiting messages |
| `chat.reveal` | POST | first person: the nonce behind the commitment |
| `chat.send` | POST | one encrypted message |
| `chat.end` | POST | end the chat and delete everything |

The receipt status `revoked` appears when a secret was deleted early. Full details are in `docs/API.md`.

### Credits

The post-quantum parts come from
[noble-post-quantum](https://github.com/paulmillr/noble-post-quantum) by Paul
Miller (MIT).

### License

Apache-2.0, see [LICENSE](LICENSE) and [NOTICE](NOTICE). ghostdrop is made by
[r33net.de](https://www.r33net.de/). If you run it somewhere, a link back in
the footer is welcome.
