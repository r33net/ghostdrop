<img src="https://raw.githubusercontent.com/r33net/ghostdrop/main/docs/logo.svg" width="80" height="80" alt="ghostdrop Logo">

# ghostdrop-cli

**DE:** Die Kommandozeile zu [ghostdrop.de](https://ghostdrop.de). Sie teilt Passwörter, API-Keys und vertrauliche Texte per Einmal-Link, ohne Anmeldung. Verschlüsselt wird auf deinem Rechner, der Server speichert nur Unlesbares. Anfragen schützt X-Wing (ML-KEM-768 + X25519) auch gegen spätere Quantencomputer. Den Chat von ghostdrop gibt es bisher nur im Browser.

**EN:** The command line for [ghostdrop.de](https://ghostdrop.de). It shares passwords, API keys and confidential text through one-time links, without sign-up. Your machine encrypts, the server stores ciphertext it cannot read. Requests use X-Wing (ML-KEM-768 + X25519) and stay safe against future quantum computers. The ghostdrop chat is in the browser only for now.

[Deutsch](#deutsch) · [English](#english) · [Doku / Docs](https://ghostdrop.de/docs/cli/) · [GitHub](https://github.com/r33net/ghostdrop) · [Docker Hub](https://hub.docker.com/r/r33net/ghostdrop)

```sh
npm install -g ghostdrop-cli
echo -n "hunter2" | ghostdrop send
```

---

## Deutsch

### Installieren

Du brauchst Node.js 20 oder neuer. Das Paket hat keine Abhängigkeiten und lädt nichts nach.

```sh
npm install -g ghostdrop-cli     # macht den Befehl "ghostdrop" verfügbar
npx ghostdrop-cli --help         # ohne Installation
```

Ein Link von der Kommandozeile öffnet sich im Browser und umgekehrt.

### Alle Befehle

| Befehl | Was er tut |
|---|---|
| `ghostdrop send` | Geheimnis verschlüsseln, Einmal-Link und Passwort ausgeben |
| `ghostdrop open <link>` | Einmal-Link abrufen und entschlüsseln |
| `ghostdrop request` | Jemanden um ein Geheimnis bitten (Post-Quantum) |
| `ghostdrop answer <link>` | Eine Anfrage beantworten |
| `ghostdrop collect [id]` | Antworten auf deine Anfragen abholen |
| `ghostdrop status` | Lesebestätigung: wartet, geöffnet oder abgelaufen |
| `ghostdrop revoke <id>` | Gesendetes Geheimnis löschen, solange es niemand geöffnet hat |
| `ghostdrop forget <id>` | Gespeicherte Anfrage oder gesendeten Eintrag vergessen. `--local` löscht nur hier, ohne den Server zu fragen |

### Senden

Das Geheimnis kommt über die Standardeingabe, aus `--file` oder aus einer verdeckten Eingabe. Als Argument nimmt `ghostdrop` es nicht an, sonst stünde es im Verlauf der Shell und in der Prozessliste.

```sh
echo -n "hunter2" | ghostdrop send          # aus einer Pipe
ghostdrop send --file psk.txt --ttl 1h      # aus einer Datei, 1 Stunde gültig
ghostdrop send                              # verdeckt eintippen
```

```text
Link:     https://ghostdrop.de/#s/kVLI…tbg/Iy_d…0Yo
Password: ddp3-t5m2-hw7h-6fyy

Pass link and password on by two different routes.
Valid until 2026-12-14T21:10:02Z, opens once.
```

Schick Link und Passwort auf zwei verschiedenen Wegen, etwa den Link per Mail und das Passwort per Chat.

Einen Zeilenumbruch am Ende einer einzelnen Zeile lässt `ghostdrop` weg, damit ein Passwort aus `echo` oder einem Editor stimmt. Text mit mehreren Zeilen, etwa ein SSH-Schlüssel, kommt unverändert an.

### Öffnen

```sh
ghostdrop open 'https://ghostdrop.de/#s/kVLI…tbg/Iy_d…0Yo'
```

Setz den Link in einfache Anführungszeichen, sonst deutet die Shell das `#`. Das Passwort fragt `ghostdrop` verdeckt ab oder nimmt es aus `GHOSTDROP_PASSWORD`. Bei einem Tippfehler fragt es erneut.

### Anfordern, antworten, abholen

Du brauchst einen Schlüssel von jemandem? Schick ihm einen Anfrage-Link. Er verschlüsselt seine Antwort mit deinem öffentlichen Schlüssel, nur du kannst sie lesen.

```sh
ghostdrop request --note "PSK Partner X"                        # du
ghostdrop answer 'https://ghostdrop.de/#r/3o9y…w0A/vuc…9g' < psk.txt   # die andere Seite
ghostdrop collect                                               # du
```

`request` gibt Link und Prüfcode aus. Vergleich den Prüfcode mit der anderen Seite, zum Beispiel am Telefon. Die Notiz bleibt auf deinem Rechner.

### Lesebestätigung und Zurückziehen

```sh
ghostdrop status
# kVLIOZqB63b1y3u9lAKtbg  sent 2026-12-14T20:10:02Z  not opened yet, valid until 2026-12-14T21:10:02Z
ghostdrop revoke kVLIOZqB63b1y3u9lAKtbg
```

Hat jemand den Link schon geöffnet, meldet `revoke` den Zeitpunkt und endet mit Rückgabewert 1.

### Optionen

| Option | Bedeutung |
|---|---|
| `--ttl 1h\|1d\|7d` | Gültigkeit, Standard 1 Tag. Sekunden gehen auch. |
| `--file <pfad>` | Geheimnis aus einer Datei lesen |
| `--no-password` | Ohne Passwort, der Link allein genügt |
| `--ask-password` | Eigenes Passwort eintippen statt eines erzeugten |
| `--note <text>` | Notiz zu einer Anfrage, bleibt auf deinem Rechner |
| `--notify` | Link an den Webhook in `GHOSTDROP_WEBHOOK` posten (Slack, Mattermost), nie das Passwort |
| `--server <url>` | Andere Instanz nutzen |
| `--json` | Eine Zeile JSON für Skripte |
| `--version`, `-h` | Version, Hilfe |

### Umgebungsvariablen

| Variable | Bedeutung |
|---|---|
| `GHOSTDROP_SERVER` | Standard-Instanz, sonst `https://ghostdrop.de/` |
| `GHOSTDROP_PASSWORD` | Eigenes Passwort für `send` statt eines erzeugten, Passwort für `open` |
| `GHOSTDROP_WEBHOOK` | Webhook-Adresse für `--notify` |
| `GHOSTDROP_STATE` | Zustandsdatei, Standard `~/.config/ghostdrop/state.json` |

### In Skripten

```sh
link=$(pwgen 32 1 | ghostdrop send --no-password --ttl 1h --json | jq -r .link)
```

Mit `--json` kommt genau eine Zeile JSON auf die Standardausgabe:

```json
{"link":"https://ghostdrop.de/#s/rCkK…8Og/yxrF…6kU","password":null,"id":"rCkKzNvckWldJxBlJPl8Og","expires":1797365403}
```

Fehler gehen auf die Fehlerausgabe, der Rückgabewert ist dann 1.

### Was auf deinem Rechner liegt

Die Zustandsdatei enthält die privaten Schlüssel offener Anfragen und die Token für die Lesebestätigung. Geheimnisse und Links speichert `ghostdrop` nicht. Ausnahme: Ein passwortgeschütztes Geheimnis, das `open` ohne Terminal und ohne passendes `GHOSTDROP_PASSWORD` nicht öffnen konnte, bleibt dort verschlüsselt liegen, bis du denselben Befehl mit Passwort wiederholst, höchstens eine Woche. Ohne den Schlüssel aus dem Link ist es wertlos.

| System | Ort | Schutz |
| --- | --- | --- |
| Linux, macOS | `$XDG_CONFIG_HOME/ghostdrop/state.json`, sonst `~/.config/ghostdrop/state.json` | Modus 600, nur dein Konto darf lesen |
| Windows | `%APPDATA%\ghostdrop\state.json` (z. B. `C:\Users\<Name>\AppData\Roaming\ghostdrop\state.json`) | Windows kennt keinen Modus 600. Die Datei erbt die Rechte des Ordners: in `%APPDATA%` sind das dein Konto, SYSTEM und die Administratoren. Liegt `GHOSTDROP_STATE` woanders, gelten die Rechte dieses Ordners. Prüfen: `icacls "%APPDATA%\ghostdrop\state.json"` |

Mit `GHOSTDROP_STATE` legst du die Datei selbst fest. `%APPDATA%` ist ein Roaming-Ordner: Mit servergespeicherten Profilen wandert die Datei mit.

### Eigene Instanz

```sh
export GHOSTDROP_SERVER=https://secrets.example.org
```

Beim Öffnen und Antworten steht die Instanz schon im Link. Für ein Zertifikat einer eigenen CA: `export NODE_EXTRA_CA_CERTS=/pfad/zur/ca.pem`.

Eine eigene Instanz betreibst du mit Docker oder auf einem PHP-Webspace:

```sh
docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
  -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
```

Anleitung: [Selbst betreiben](https://ghostdrop.de/docs/self-hosting/) · [Docker](https://hub.docker.com/r/r33net/ghostdrop) · [GitHub](https://github.com/r33net/ghostdrop)

### Lizenz

Apache-2.0. Sicherheitslücken bitte nach [SECURITY.md](https://github.com/r33net/ghostdrop/blob/main/SECURITY.md) melden.

---

## English

### Install

You need Node.js 20 or newer. The package has no dependencies and downloads nothing.

```sh
npm install -g ghostdrop-cli     # makes the command "ghostdrop" available
npx ghostdrop-cli --help         # without installing
```

A link made on the command line opens in the browser and the other way round.

### All commands

| Command | What it does |
|---|---|
| `ghostdrop send` | Encrypt a secret, print a one-time link and password |
| `ghostdrop open <link>` | Fetch and decrypt a one-time link |
| `ghostdrop request` | Ask someone for a secret (post-quantum) |
| `ghostdrop answer <link>` | Answer a request |
| `ghostdrop collect [id]` | Fetch the answers to your requests |
| `ghostdrop status` | Read receipt: waiting, opened or expired |
| `ghostdrop revoke <id>` | Delete a secret you sent while nobody has opened it |
| `ghostdrop forget <id>` | Drop a stored request or sent entry. `--local` deletes it here only, without asking the server |

### Send

The secret comes from standard input, from `--file` or from a hidden prompt. `ghostdrop` does not take it as an argument, because it would end up in the shell history and the process list.

```sh
echo -n "hunter2" | ghostdrop send          # from a pipe
ghostdrop send --file psk.txt --ttl 1h      # from a file, valid for 1 hour
ghostdrop send                              # type it at a hidden prompt
```

```text
Link:     https://ghostdrop.de/#s/kVLI…tbg/Iy_d…0Yo
Password: ddp3-t5m2-hw7h-6fyy

Pass link and password on by two different routes.
Valid until 2026-12-14T21:10:02Z, opens once.
```

Send link and password by two different routes, say the link by mail and the password by chat.

`ghostdrop` drops the line break after a single line, so a password from `echo` or an editor is right. Text with several lines, such as an SSH key, arrives unchanged.

### Open

```sh
ghostdrop open 'https://ghostdrop.de/#s/kVLI…tbg/Iy_d…0Yo'
```

Put the link in single quotes, otherwise the shell interprets the `#`. `ghostdrop` asks for the password at a hidden prompt or takes it from `GHOSTDROP_PASSWORD`. After a typo it asks again.

### Request, answer, collect

Need a key from someone? Send them a request link. They encrypt their answer with your public key, and only you can read it.

```sh
ghostdrop request --note "PSK partner X"                        # you
ghostdrop answer 'https://ghostdrop.de/#r/3o9y…w0A/vuc…9g' < psk.txt   # the other side
ghostdrop collect                                               # you
```

`request` prints the link and a check code. Compare the check code with the other side, on the phone for example. The note stays on your machine.

### Read receipt and revoke

```sh
ghostdrop status
# kVLIOZqB63b1y3u9lAKtbg  sent 2026-12-14T20:10:02Z  not opened yet, valid until 2026-12-14T21:10:02Z
ghostdrop revoke kVLIOZqB63b1y3u9lAKtbg
```

If someone has opened the link already, `revoke` reports the time and exits with code 1.

### Options

| Option | Meaning |
|---|---|
| `--ttl 1h\|1d\|7d` | Validity, 1 day by default. Seconds work too. |
| `--file <path>` | Read the secret from a file |
| `--no-password` | No password, the link alone is enough |
| `--ask-password` | Type your own password instead of a generated one |
| `--note <text>` | Note for a request, stays on your machine |
| `--notify` | Post the link to the webhook in `GHOSTDROP_WEBHOOK` (Slack, Mattermost), never the password |
| `--server <url>` | Use another instance |
| `--json` | One line of JSON for scripts |
| `--version`, `-h` | Version, help |

### Environment

| Variable | Meaning |
|---|---|
| `GHOSTDROP_SERVER` | Default instance, otherwise `https://ghostdrop.de/` |
| `GHOSTDROP_PASSWORD` | Your own password for `send` instead of a generated one, password for `open` |
| `GHOSTDROP_WEBHOOK` | Webhook address for `--notify` |
| `GHOSTDROP_STATE` | State file, default `~/.config/ghostdrop/state.json` |

### In scripts

```sh
link=$(pwgen 32 1 | ghostdrop send --no-password --ttl 1h --json | jq -r .link)
```

With `--json` exactly one line of JSON goes to standard output:

```json
{"link":"https://ghostdrop.de/#s/rCkK…8Og/yxrF…6kU","password":null,"id":"rCkKzNvckWldJxBlJPl8Og","expires":1797365403}
```

Errors go to standard error and the exit code is 1.

### What stays on your machine

The state file holds the private keys of open requests and the tokens for read receipts. `ghostdrop` stores no secrets and no links, with one exception: a password-protected secret that `open` could not open without a terminal and without a matching `GHOSTDROP_PASSWORD` stays there encrypted until you run the same command with the password, for a week at most. Without the key from the link it is worthless.

| System | Location | Protection |
| --- | --- | --- |
| Linux, macOS | `$XDG_CONFIG_HOME/ghostdrop/state.json`, otherwise `~/.config/ghostdrop/state.json` | mode 600, only your account can read it |
| Windows | `%APPDATA%\ghostdrop\state.json` (for example `C:\Users\<name>\AppData\Roaming\ghostdrop\state.json`) | Windows has no mode 600. The file takes the permissions of its folder: in `%APPDATA%` that is your account, SYSTEM and the administrators. If `GHOSTDROP_STATE` points elsewhere, that folder's permissions apply. Check with `icacls "%APPDATA%\ghostdrop\state.json"` |

`GHOSTDROP_STATE` sets the file yourself. `%APPDATA%` is a roaming folder: with roaming profiles the file travels along.

### Your own instance

```sh
export GHOSTDROP_SERVER=https://secrets.example.org
```

When opening and answering, the instance is part of the link. For a certificate from your own CA: `export NODE_EXTRA_CA_CERTS=/path/to/ca.pem`.

Run your own instance with Docker or on PHP web hosting:

```sh
docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
  -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
```

Guide: [Self-hosting](https://ghostdrop.de/docs/self-hosting/) · [Docker](https://hub.docker.com/r/r33net/ghostdrop) · [GitHub](https://github.com/r33net/ghostdrop)

### License

Apache-2.0. Please report vulnerabilities as described in [SECURITY.md](https://github.com/r33net/ghostdrop/blob/main/SECURITY.md).
