# ghostdrop mit Docker · with Docker

[Deutsch](#deutsch) · [English](#english)

---

## Deutsch

Das Image [`r33net/ghostdrop`](https://hub.docker.com/r/r33net/ghostdrop)
liegt auf Docker Hub und als `ghcr.io/r33net/ghostdrop` bei GitHub, für amd64
und arm64. Es ist klein (30 bis 45 MB je nach Architektur, Alpine Linux) und
enthält Apache und das PHP-Backend von ghostdrop. Der Container spricht nur
HTTP auf Port 80, HTTPS übernimmt ein Reverse Proxy davor.

### Ausprobieren

```sh
docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
  -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
```

Öffne `http://localhost:8080`. Auf dem eigenen Rechner reicht das, weil
Browser `localhost` wie eine HTTPS-Seite behandeln. Für alle anderen Adressen
braucht ghostdrop HTTPS: Die Verschlüsselung im Browser (WebCrypto) arbeitet
nur dort. Dafür sind die drei Varianten unten da.

Tags: `latest` ist das neueste Release, `0.5` die neueste Version der Reihe
0.5, `0.5.2` genau diese Version.

### Welche Variante passt?

| Du hast … | Nimm | Datei |
|---|---|---|
| einen Server mit freien Ports 80/443 und willst möglichst wenig einrichten | **Traefik** (holt und erneuert das Zertifikat selbst) | `compose.traefik.yml` |
| dasselbe, magst aber lieber nginx | **nginx-proxy + acme-companion** | `compose.nginx.yml` |
| schon einen Reverse Proxy (nginx, Nginx Proxy Manager, Caddy, Traefik, Cloudflare Tunnel …) | **nur ghostdrop**, dein Proxy davor | `compose.proxy.yml` |

### Voraussetzungen

- Linux-Server mit Docker und dem Compose-Plugin (`docker compose version`).
- Für Traefik und nginx:
  - eine Domain oder Subdomain, deren DNS-Eintrag (A, bei IPv6 auch AAAA) auf den Server zeigt,
  - Ports 80 und 443 aus dem Internet erreichbar (Firewall, Router), und kein anderer Dienst belegt sie.
- Rund 50 MB RAM für ghostdrop, dazu der Proxy.

### Schnellstart mit Traefik

Du brauchst zwei Dateien, das Repo musst du nicht klonen:

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.traefik.yml
curl -fsSL -o .env https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/.env.example
nano .env               # GHOSTDROP_DOMAIN und ACME_EMAIL eintragen
docker compose -f compose.traefik.yml up -d
```

Nach etwa einer Minute ist ghostdrop unter `https://<deine Domain>/` erreichbar.
Traefik holt das Zertifikat beim ersten Aufruf, leitet http auf https um und
erneuert das Zertifikat selbst.

### Schnellstart mit nginx

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.nginx.yml
curl -fsSL -o .env https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/.env.example
nano .env               # GHOSTDROP_DOMAIN und ACME_EMAIL eintragen
docker compose -f compose.nginx.yml up -d
```

`acme-companion` holt das Zertifikat in den ersten ein bis zwei Minuten. Bis
dahin antwortet nginx auf https mit einem Fehler. Den
Fortschritt zeigt `docker compose -f compose.nginx.yml logs -f acme-companion`.

### Hinter einem vorhandenen Reverse Proxy

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.proxy.yml
docker compose -f compose.proxy.yml up -d
```

Der Container lauscht dann auf `127.0.0.1:8080`. Richte in deinem Proxy einen
Host für deine Domain ein, der auf `http://127.0.0.1:8080` zeigt:

- **nginx:** vollständiges Beispiel in [`nginx.example.conf`](nginx.example.conf).
- **Nginx Proxy Manager:** Proxy Host anlegen, Ziel `http://<server>:8080` (dafür `GHOSTDROP_BIND`, siehe unten),
  SSL mit Let's Encrypt, unter *Advanced* `access_log off;` eintragen.
- **Caddy:** `ghostdrop.example.org { reverse_proxy 127.0.0.1:8080 }` reicht. Caddy setzt `X-Forwarded-For` selbst und schreibt ohne `log`-Direktive kein Zugriffsprotokoll. Als Datei: [`Caddyfile.example`](Caddyfile.example).
- **Cloudflare Tunnel:** Public Hostname → `http://127.0.0.1:8080`, wenn `cloudflared` auf demselben Rechner läuft (nicht im Container).

Läuft der Proxy auf einem **anderen Rechner** oder selbst in einem Container, leg neben die Compose-Datei
eine `.env` und setz darin `GHOSTDROP_BIND` auf die LAN-Adresse dieses Servers
und `GHOSTDROP_TRUSTED_PROXIES` auf die Adresse des Proxys.

### Einstellungen

Alle in `.env`, alle optional außer Domain und Mail bei Traefik/nginx.

| Variable | Standard | Bedeutung |
|---|---|---|
| `GHOSTDROP_DOMAIN` | keiner | Domain (Traefik, nginx) |
| `ACME_EMAIL` | keiner | Mail-Adresse für Let's Encrypt (Traefik, nginx) |
| `GHOSTDROP_BIND`, `GHOSTDROP_PORT` | `127.0.0.1`, `8080` | wo der Container lauscht (nur `compose.proxy.yml`) |
| `GHOSTDROP_TRUSTED_PROXIES` | alle privaten Netze | Proxys, die die Client-Adresse mitteilen dürfen |
| `GHOSTDROP_IP_HEADER` | `X-Forwarded-For` | Header mit der Client-Adresse |
| `GHOSTDROP_TTL_OPTIONS` | `3600,86400,604800` | wählbare Gültigkeiten in Sekunden |
| `GHOSTDROP_MAX_TEXT_BYTES` | `65536` | größtes Geheimnis in Bytes, bis etwa 700000 ohne Änderung am Image |
| `GHOSTDROP_POW_BITS` | `16` | Proof of Work für schreibende Anfragen, `0` = aus |
| `GHOSTDROP_RATE_WRITE` | `30` | schreibende Anfragen pro Client und Stunde, `0` = kein Limit |
| `GHOSTDROP_RATE_READ` | `300` | lesende Anfragen pro Client und Stunde, `0` = kein Limit |
| `GHOSTDROP_RATE_CHAT` | `10` | neue Chats pro Client und Stunde, `0` = kein Limit |
| `GHOSTDROP_RECEIPT_DAYS` | `7` | so lange bleibt eine Lesebestätigung nach Ablauf abrufbar |
| `GHOSTDROP_IMAGE` | `r33net/ghostdrop:latest` | Image, das läuft (feste Version, GHCR oder eigener Bau) |

Nach einer Änderung denselben `docker compose … up -d` noch einmal ausführen.

### Client-Adresse und Rate-Limit

ghostdrop begrenzt Anfragen pro Client. Hinter einem Proxy sieht der Container
aber nur die Adresse des Proxys. Darum liest er die echte Adresse aus
`X-Forwarded-For`, und zwar nur, wenn die Anfrage von einem vertrauenswürdigen
Proxy kommt (`GHOSTDROP_TRUSTED_PROXIES`). Die Traefik- und nginx-Varianten
passen ohne Änderung. Im Standard gilt jedes private Netz als vertrauenswürdig;
kann jemand aus deinem LAN den Container direkt erreichen, kann er sich eine
beliebige Adresse geben. Trag deshalb, wenn möglich, nur die Adresse deines
Proxys ein.

### Daten, Logs, Backup

- Die verschlüsselten Einträge liegen im Volume `data` (`/var/lib/ghostdrop`).
  Ein Backup lohnt kaum: Geheimnisse gelten höchstens 7 Tage. Spiel es nicht
  zurück: Schon abgerufene und zurückgerufene Geheimnisse ließen sich sonst
  noch einmal abrufen.
- **Eigener Ordner statt Volume** (`- /pfad:/var/lib/ghostdrop`): Ein leerer
  Ordner, frisch mit `mkdir` angelegt, wird beim Start automatisch übernommen.
  Ist er nicht leer oder für den Container nicht lesbar (gehört einem anderen
  Benutzer, Rechte 700), bricht der Start mit einer Meldung ab:
  `chown -R 100:101 /pfad && chmod 700 /pfad` behebt das.
- ghostdrop schreibt **kein Zugriffsprotokoll**. Das Fehlerprotokoll (`docker logs`)
  enthält keine Client-Adressen. Traefik schreibt von sich aus keins, bei nginx
  ist es abgeschaltet (`DISABLE_ACCESS_LOGS`). Bei einem eigenen Proxy schalte es
  für diesen Host selbst ab.
- Links zu Unterstützen, Impressum und Datenschutz stehen in `public/config.js` (`support`, `imprint`, `privacy`). Im Container bindest du dafür eine eigene Datei ein: `- ./config.js:/var/www/html/config.js:ro` unter `volumes` des Dienstes `ghostdrop`.
- Abgelaufene Einträge räumt die API nebenbei auf. Wer es pünktlich will, ruft
  per Cron auf: `docker compose -f compose.<variante>.yml exec -u apache ghostdrop php /var/www/html/api/cleanup.php`

### Updates

```sh
cd ghostdrop
docker compose -f compose.<variante>.yml pull
docker compose -f compose.<variante>.yml up -d
```

Offene Geheimnisse bleiben erhalten. Steht in `.env` eine feste Version
(`GHOSTDROP_IMAGE=r33net/ghostdrop:0.5.2`), trag dort zuerst die neue ein.

### Selbst bauen

Wer das Image aus dem Quelltext bauen will, klont das Repo und trägt den
eigenen Namen in `.env` ein:

```sh
git clone https://github.com/r33net/ghostdrop && cd ghostdrop
docker build -f docker/Dockerfile -t ghostdrop:lokal .
echo 'GHOSTDROP_IMAGE=ghostdrop:lokal' >> .env
```

### Sicherheit des Containers

- Läuft ohne Rechte, die er nicht braucht (`cap_drop: ALL`, nur vier zurück),
  mit `no-new-privileges` und 256 MB Speichergrenze. Apache arbeitet als
  Benutzer `apache`, nur der Startprozess ist root.
- Im Image: Alpine, Apache, PHP-Kern mit ctype und OPcache. Kein Compiler, kein curl.
- PHP darf keine Programme starten und keine URLs öffnen.
- Traefik und nginx-proxy lesen den **Docker-Socket** (nur lesend), um die
  Container zu finden. Das ist bei beiden üblich, gibt ihnen aber weitreichende
  Einsicht. Wer das nicht will, schaltet einen Socket-Proxy
  (z. B. `tecnativa/docker-socket-proxy`) dazwischen oder nimmt `compose.proxy.yml`.

### Fehlersuche

| Problem | Ursache und Lösung |
|---|---|
| Seite lädt, aber Senden scheitert sofort | Seite läuft ohne HTTPS. WebCrypto braucht HTTPS (oder `localhost`). |
| Kein Zertifikat | DNS zeigt nicht auf den Server, oder Port 80/443 ist von außen nicht erreichbar. Logs: `docker compose … logs traefik` bzw. `… logs acme-companion`. |
| `bind: address already in use` | Ein anderer Dienst belegt Port 80/443. Diesen stoppen oder `compose.proxy.yml` nehmen. |
| Container startet nicht, Meldung zum Datenordner | Ordner gehört jemand anderem, siehe *Daten*. |
| Fehler „Zu viele Anfragen“ für alle Nutzer | Proxy gibt die Client-Adresse nicht weiter, alle zählen als eine. `X-Forwarded-For` im Proxy setzen, `GHOSTDROP_TRUSTED_PROXIES` prüfen. |
| Zustand | `docker compose -f compose.<variante>.yml ps` zeigt ihn, ghostdrop sollte `healthy` sein. |

---

## English

The image [`r33net/ghostdrop`](https://hub.docker.com/r/r33net/ghostdrop) is
on Docker Hub and as `ghcr.io/r33net/ghostdrop` on GitHub, for amd64 and
arm64. It is small (30 to 45 MB depending on the architecture, Alpine Linux)
and holds Apache and the PHP backend of ghostdrop. The container speaks plain
HTTP on port 80; a reverse proxy in front handles HTTPS.

### Try it

```sh
docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
  -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
```

Open `http://localhost:8080`. On your own machine that is enough, because
browsers treat `localhost` like an HTTPS page. Every other address needs
HTTPS: the encryption in the browser (WebCrypto) only works there. The three
variants below take care of that.

Tags: `latest` is the newest release, `0.5` the newest version of the 0.5
line, `0.5.2` exactly that version.

### Which variant fits?

| You have … | Use | File |
|---|---|---|
| a server with ports 80/443 free and want it as simple as possible | **Traefik** (fetches and renews the certificate itself) | `compose.traefik.yml` |
| the same, but prefer nginx | **nginx-proxy + acme-companion** | `compose.nginx.yml` |
| a reverse proxy already (nginx, Nginx Proxy Manager, Caddy, Traefik, Cloudflare Tunnel …) | **ghostdrop only**, your proxy in front | `compose.proxy.yml` |

### Requirements

- A Linux server with Docker and the Compose plugin (`docker compose version`).
- For Traefik and nginx:
  - a domain or subdomain whose DNS record (A, with IPv6 also AAAA) points to the server,
  - ports 80 and 443 reachable from the internet (firewall, router) and not used by another service.
- About 50 MB of RAM for ghostdrop, plus the proxy.

### Quick start with Traefik

You need two files; there is no need to clone the repository:

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.traefik.yml
curl -fsSL -o .env https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/.env.example
nano .env               # set GHOSTDROP_DOMAIN and ACME_EMAIL
docker compose -f compose.traefik.yml up -d
```

After about a minute ghostdrop answers at `https://<your domain>/`. Traefik
fetches the certificate on the first request, redirects http to https and
renews the certificate by itself.

### Quick start with nginx

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.nginx.yml
curl -fsSL -o .env https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/.env.example
nano .env               # set GHOSTDROP_DOMAIN and ACME_EMAIL
docker compose -f compose.nginx.yml up -d
```

`acme-companion` fetches the certificate within the first minute or two. Until
then nginx answers https with an error. Follow the progress with
`docker compose -f compose.nginx.yml logs -f acme-companion`.

### Behind an existing reverse proxy

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.proxy.yml
docker compose -f compose.proxy.yml up -d
```

The container then listens on `127.0.0.1:8080`. In your proxy, add a host for
your domain that points to `http://127.0.0.1:8080`:

- **nginx:** complete example in [`nginx.example.conf`](nginx.example.conf).
- **Nginx Proxy Manager:** add a proxy host, target `http://<server>:8080` (needs `GHOSTDROP_BIND`, see below),
  SSL with Let's Encrypt, and `access_log off;` under *Advanced*.
- **Caddy:** `ghostdrop.example.org { reverse_proxy 127.0.0.1:8080 }` is enough. Caddy sets `X-Forwarded-For` itself and writes no access log without a `log` directive. As a file: [`Caddyfile.example`](Caddyfile.example).
- **Cloudflare Tunnel:** public hostname → `http://127.0.0.1:8080` if `cloudflared` runs on the same machine (not in a container).

If the proxy runs on **another machine** or in a container itself, put a `.env` next to the compose
file and set `GHOSTDROP_BIND` to this server's LAN address and
`GHOSTDROP_TRUSTED_PROXIES` to the proxy's address.

### Settings

All in `.env`, all optional except domain and mail for Traefik/nginx.

| Variable | Default | Meaning |
|---|---|---|
| `GHOSTDROP_DOMAIN` | none | domain (Traefik, nginx) |
| `ACME_EMAIL` | none | mail address for Let's Encrypt (Traefik, nginx) |
| `GHOSTDROP_BIND`, `GHOSTDROP_PORT` | `127.0.0.1`, `8080` | where the container listens (`compose.proxy.yml` only) |
| `GHOSTDROP_TRUSTED_PROXIES` | all private networks | proxies allowed to pass the client address |
| `GHOSTDROP_IP_HEADER` | `X-Forwarded-For` | header with the client address |
| `GHOSTDROP_TTL_OPTIONS` | `3600,86400,604800` | validity choices in seconds |
| `GHOSTDROP_MAX_TEXT_BYTES` | `65536` | largest secret in bytes, up to about 700000 without changing the image |
| `GHOSTDROP_POW_BITS` | `16` | proof of work for write requests, `0` = off |
| `GHOSTDROP_RATE_WRITE` | `30` | write requests per client and hour, `0` = no limit |
| `GHOSTDROP_RATE_READ` | `300` | read requests per client and hour, `0` = no limit |
| `GHOSTDROP_RATE_CHAT` | `10` | new chats per client and hour, `0` = no limit |
| `GHOSTDROP_RECEIPT_DAYS` | `7` | days a read receipt stays available after expiry |
| `GHOSTDROP_IMAGE` | `r33net/ghostdrop:latest` | image to run (fixed version, GHCR or your own build) |

After a change, run the same `docker compose … up -d` again.

### Client address and rate limit

ghostdrop limits requests per client. Behind a proxy the container only sees
the proxy's address, so it reads the real one from `X-Forwarded-For`, but only
when the request comes from a trusted proxy (`GHOSTDROP_TRUSTED_PROXIES`). The
Traefik and nginx variants work as they are. By default every private network
counts as trusted; anyone in your LAN who can reach the container directly can
claim any address. Where you can, set it to your proxy's address only.

### Data, logs, backup

- The encrypted entries live in the volume `data` (`/var/lib/ghostdrop`). A
  backup is hardly worth it: secrets are valid for 7 days at most. Do not
  restore one: secrets that were fetched or revoked since could be fetched
  again.
- **Own folder instead of a volume** (`- /path:/var/lib/ghostdrop`): an empty
  folder, freshly made with `mkdir`, is taken over at start. If it is not empty
  or the container cannot read it (it belongs to another user, mode 700), the
  start stops with a message; `chown -R 100:101 /path && chmod 700 /path` fixes it.
- ghostdrop writes **no access log**. The error log (`docker logs`) contains no
  client addresses. Traefik writes none by default, for nginx it is switched off
  (`DISABLE_ACCESS_LOGS`). With your own proxy, switch it off for this host.
- Links to a support page, an imprint and a privacy notice live in `public/config.js` (`support`, `imprint`, `privacy`). In the container, mount a file of your own for that: `- ./config.js:/var/www/html/config.js:ro` under `volumes` of the `ghostdrop` service.
- The API removes expired entries along the way. To do it on time, call from
  cron: `docker compose -f compose.<variant>.yml exec -u apache ghostdrop php /var/www/html/api/cleanup.php`

### Updates

```sh
cd ghostdrop
docker compose -f compose.<variant>.yml pull
docker compose -f compose.<variant>.yml up -d
```

Open secrets are kept. If `.env` pins a version
(`GHOSTDROP_IMAGE=r33net/ghostdrop:0.5.2`), enter the new one there first.

### Build it yourself

To build the image from source, clone the repository and name your build in
`.env`:

```sh
git clone https://github.com/r33net/ghostdrop && cd ghostdrop
docker build -f docker/Dockerfile -t ghostdrop:local .
echo 'GHOSTDROP_IMAGE=ghostdrop:local' >> .env
```

### Container security

- Runs without rights it does not need (`cap_drop: ALL`, four added back), with
  `no-new-privileges` and a 256 MB memory limit. Apache works as user `apache`;
  only the start process is root.
- In the image: Alpine, Apache, the PHP core with ctype and OPcache. No
  compiler, no curl.
- PHP may not start programs or open URLs.
- Traefik and nginx-proxy read the **Docker socket** (read-only) to find the
  containers. That is common for both but gives them a wide view. If you do not
  want that, put a socket proxy in between (for example
  `tecnativa/docker-socket-proxy`) or use `compose.proxy.yml`.

### Troubleshooting

| Problem | Cause and fix |
|---|---|
| Page loads, but sending fails at once | The page runs without HTTPS. WebCrypto needs HTTPS (or `localhost`). |
| No certificate | DNS does not point to the server, or port 80/443 is not reachable from outside. Logs: `docker compose … logs traefik` or `… logs acme-companion`. |
| `bind: address already in use` | Another service uses port 80/443. Stop it or use `compose.proxy.yml`. |
| Container does not start, message about the data folder | The folder belongs to someone else, see *Data*. |
| "Too many requests" for every user | The proxy does not pass the client address, so everyone counts as one. Set `X-Forwarded-For` in the proxy, check `GHOSTDROP_TRUSTED_PROXIES`. |
| Status | `docker compose -f compose.<variant>.yml ps` shows it; ghostdrop should be `healthy`. |
