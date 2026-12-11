# Content of the Docker documentation page; loaded by content.py.
DK_START = lambda f: code(f"""
git clone https://github.com/r33net/ghostdrop
cd ghostdrop
cp docker/.env.example docker/.env
nano docker/.env        # GHOSTDROP_DOMAIN, ACME_EMAIL
docker compose -f docker/compose.{f}.yml --env-file docker/.env up -d --build
""")
DK_PROXY = code("""
git clone https://github.com/r33net/ghostdrop
cd ghostdrop
docker compose -f docker/compose.proxy.yml up -d --build
""")
DK_NGINX = code("""
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto https;
}
""")
DK_UPDATE = code("""
cd ghostdrop
git pull
docker compose -f docker/compose.<variant>.yml --env-file docker/.env up -d --build
""")
DK_CLEAN = code("docker compose -f docker/compose.<variant>.yml exec ghostdrop php /var/www/html/api/cleanup.php")
DK_CHOWN = code("chown -R 100:101 /path && chmod 700 /path")
DK_VARS = [
    ('GHOSTDROP_DOMAIN', 'Domain der Instanz. Pflicht für Traefik und nginx.', 'Domain of the instance. Required for Traefik and nginx.'),
    ('ACME_EMAIL', 'Mail-Adresse für Let\'s Encrypt. Pflicht für Traefik und nginx.', 'Mail address for Let\'s Encrypt. Required for Traefik and nginx.'),
    ('GHOSTDROP_BIND', 'Adresse, auf der der Container lauscht. Nur <code>compose.proxy.yml</code>, Standard <code>127.0.0.1</code>.', 'Address the container listens on. <code>compose.proxy.yml</code> only, default <code>127.0.0.1</code>.'),
    ('GHOSTDROP_PORT', 'Port dazu, Standard <code>8080</code>.', 'The port for it, default <code>8080</code>.'),
    ('GHOSTDROP_TRUSTED_PROXIES', 'Proxys, die die Client-Adresse mitteilen dürfen. Standard: alle privaten Netze.', 'Proxies that may pass on the client address. Default: all private networks.'),
    ('GHOSTDROP_IP_HEADER', 'Kopfzeile mit der Client-Adresse, Standard <code>X-Forwarded-For</code>.', 'Header with the client address, default <code>X-Forwarded-For</code>.'),
    ('GHOSTDROP_IMAGE', 'Name des gebauten Images, Standard <code>ghostdrop</code>.', 'Name of the built image, default <code>ghostdrop</code>.'),
]
def dk_vars(de):
    rows = '\n'.join(f'    <tr><th><code>{n}</code></th><td>{d if de else e}</td></tr>' for n, d, e in DK_VARS)
    return f'<table>\n  <thead><tr><th>Variable</th><th>{"Bedeutung" if de else "Meaning"}</th></tr></thead>\n  <tbody>\n{rows}\n  </tbody>\n</table>'

doc('docker', 'Docker', 'Docker',
 'Run ghostdrop in a Docker container, with Traefik or nginx and Let\'s Encrypt, or behind an existing reverse proxy.',
f"""
<h1>Docker</h1>
<p class="lead">Ein kleines Image (30 bis 45 MB je nach Architektur, Alpine, Apache und PHP). Der Container spricht nur HTTP, HTTPS übernimmt ein Reverse Proxy davor.</p>
<p>Ohne HTTPS geht es nicht: Die Verschlüsselung im Browser funktioniert nur auf HTTPS-Seiten. Mehr dazu unter <a href="{{HERE}}tls/">HTTPS und Zertifikate</a>.</p>

<h2>Welche Variante passt?</h2>
<table>
  <thead><tr><th>Du hast</th><th>Nimm</th><th>Datei</th></tr></thead>
  <tbody>
    <tr><th>einen Server mit freien Ports 80 und 443</th><td>Traefik. Holt und erneuert das Zertifikat selbst.</td><td><code class="nowrap">compose.traefik.yml</code></td></tr>
    <tr><th>dasselbe, lieber mit nginx</th><td>nginx-proxy mit acme-companion</td><td><code class="nowrap">compose.nginx.yml</code></td></tr>
    <tr><th>schon einen Reverse Proxy</th><td>nur ghostdrop, dein Proxy davor</td><td><code class="nowrap">compose.proxy.yml</code></td></tr>
  </tbody>
</table>

<h2>Voraussetzungen</h2>
<ul>
  <li>Linux-Server mit Docker und dem Compose-Plugin (<code>docker compose version</code>).</li>
  <li>Für Traefik und nginx: eine Domain, deren DNS-Eintrag (A, bei IPv6 auch AAAA) auf den Server zeigt.</li>
  <li>Für Traefik und nginx: Ports 80 und 443 aus dem Internet erreichbar und von keinem anderen Dienst belegt.</li>
  <li>Rund 50 MB Arbeitsspeicher für ghostdrop, dazu der Proxy.</li>
</ul>

<h2 id="traefik">Schnellstart mit Traefik</h2>
{DK_START('traefik')}
<p>Nach etwa einer Minute antwortet ghostdrop unter <code>https://&lt;deine Domain&gt;/</code>. Traefik holt das Zertifikat beim ersten Aufruf, leitet http auf https um und erneuert das Zertifikat selbst.</p>

<h2 id="nginx">Schnellstart mit nginx</h2>
{DK_START('nginx')}
<p><code>acme-companion</code> holt das Zertifikat in den ersten ein bis zwei Minuten. Bis dahin antwortet nginx auf https mit einem Fehler. Den Fortschritt zeigt <code>docker compose -f docker/compose.nginx.yml logs -f acme-companion</code>.</p>

<h2 id="proxy">Hinter einem vorhandenen Reverse Proxy</h2>
{DK_PROXY}
<p>Der Container lauscht dann auf <code>127.0.0.1:8080</code>. Richte in deinem Proxy einen Host für deine Domain ein, der dorthin zeigt.</p>
<ul>
  <li><strong>nginx:</strong> der Block unten, vollständig in <code>docker/nginx.example.conf</code>.</li>
  <li><strong>Caddy:</strong> drei Zeilen, siehe <code>docker/Caddyfile.example</code>.</li>
  <li><strong>Nginx Proxy Manager:</strong> Proxy Host mit Ziel <code>http://&lt;server&gt;:8080</code> anlegen, SSL mit Let's Encrypt, unter „Advanced“ <code>access_log off;</code> eintragen.</li>
  <li><strong>Cloudflare Tunnel:</strong> Public Hostname auf <code>http://&lt;server&gt;:8080</code>.</li>
</ul>
{DK_NGINX}
<p>Läuft der Proxy auf einem anderen Rechner, dann setz in <code>docker/.env</code> <code>GHOSTDROP_BIND</code> auf die LAN-Adresse dieses Servers und <code>GHOSTDROP_TRUSTED_PROXIES</code> auf die Adresse des Proxys. Starte mit <code>--env-file docker/.env</code>.</p>

<h2>Einstellungen</h2>
<p>Alle stehen in <code>docker/.env</code>, eine kommentierte Vorlage ist <code>docker/.env.example</code>. Nach einer Änderung führst du denselben <code>docker compose … up -d</code> noch einmal aus.</p>
{dk_vars(True)}
<p>Dazu kommen die Einstellungen von ghostdrop selbst, alle optional: <code>GHOSTDROP_TTL_OPTIONS</code>, <code>GHOSTDROP_POW_BITS</code>, <code>GHOSTDROP_RATE_WRITE</code>, <code>GHOSTDROP_RATE_READ</code> und <code>GHOSTDROP_RECEIPT_DAYS</code>. Ihre Bedeutung steht unter <a href="{{HERE}}configuration/">Konfiguration</a>.</p>

<h2>Client-Adresse und Limit</h2>
<p>ghostdrop begrenzt Anfragen pro Client. Hinter einem Proxy sieht der Container aber nur die Adresse des Proxys. Er liest die echte Adresse deshalb aus <code>X-Forwarded-For</code>, und zwar nur, wenn die Anfrage von einem Proxy aus <code>GHOSTDROP_TRUSTED_PROXIES</code> kommt.</p>
<ul>
  <li>Die Varianten mit Traefik und nginx passen ohne Änderung.</li>
  <li>Im Standard gilt jedes private Netz als vertrauenswürdig. Wer den Container aus deinem LAN direkt erreicht, kann sich eine beliebige Adresse geben. Trag deshalb nach Möglichkeit nur die Adresse deines Proxys ein.</li>
  <li>Gibt der Proxy den Header nicht weiter, zählen alle Besucher als einer und laufen gemeinsam ins Limit.</li>
</ul>

<h2 id="data">Daten und Protokolle</h2>
<ul>
  <li>Die verschlüsselten Einträge liegen im Volume <code>data</code> unter <code>/var/lib/ghostdrop</code>. Ein Backup lohnt kaum: Nach höchstens 7 Tagen ist alles abgelaufen.</li>
  <li>Bindest du statt des Volumes einen eigenen Ordner ein, übernimmt der Container ihn beim Start, wenn er leer ist. Gehört ein nicht leerer Ordner jemand anderem, bricht der Start mit einer Meldung ab. Der erste Befehl unten behebt das.</li>
  <li>ghostdrop schreibt kein Zugriffsprotokoll, und das Fehlerprotokoll (<code>docker logs</code>) enthält keine Client-Adressen. Traefik schreibt von sich aus kein Zugriffsprotokoll, in der nginx-Variante ist es abgeschaltet. Bei einem eigenen Proxy schaltest du es für diesen Host selbst ab.</li>
  <li>Links zu Impressum und Datenschutz stehen in <code>config.js</code> (<code>imprint</code>, <code>privacy</code>). Im Container bindest du dafür eine eigene Datei ein: <code>- ./config.js:/var/www/html/config.js:ro</code> unter <code>volumes</code> des Dienstes <code>ghostdrop</code>.</li>
  <li>Abgelaufene Einträge räumt die API nebenbei auf. Soll das pünktlich geschehen, ruf den zweiten Befehl per Cron auf.</li>
</ul>
{DK_CHOWN}
{DK_CLEAN}

<h2>Updates</h2>
{DK_UPDATE}
<p>Offene Geheimnisse bleiben dabei erhalten.</p>

<h2>Sicherheit des Containers</h2>
<ul>
  <li>Der Container läuft ohne Rechte, die er nicht braucht (<code>cap_drop: ALL</code>, vier einzelne zurück), mit <code>no-new-privileges</code> und 256 MB Speichergrenze. Apache arbeitet als Benutzer <code>apache</code>, nur der Startprozess ist root.</li>
  <li>Im Image stecken Alpine, Apache und der PHP-Kern mit ctype und OPcache. Compiler und curl fehlen.</li>
  <li>PHP darf keine Programme starten und keine URLs öffnen.</li>
  <li>Traefik und nginx-proxy lesen den Docker-Socket, um die Container zu finden. Das ist bei beiden üblich, gibt ihnen aber weitreichende Einsicht in den Host. Wer das nicht will, schaltet einen Socket-Proxy dazwischen oder nimmt <code>compose.proxy.yml</code>.</li>
</ul>

<h2>Fehlersuche</h2>
<table>
  <thead><tr><th>Problem</th><th>Ursache und Lösung</th></tr></thead>
  <tbody>
    <tr><th>Seite lädt, Senden scheitert sofort</th><td>Die Seite läuft ohne HTTPS. WebCrypto braucht HTTPS oder <code>localhost</code>.</td></tr>
    <tr><th>Kein Zertifikat</th><td>Der DNS-Eintrag zeigt nicht auf den Server, oder Port 80 oder 443 ist von außen nicht erreichbar. Sieh in die Logs von <code>traefik</code> oder <code>acme-companion</code>.</td></tr>
    <tr><th><code>address already in use</code></th><td>Ein anderer Dienst belegt Port 80 oder 443. Stopp ihn oder nimm <code>compose.proxy.yml</code>.</td></tr>
    <tr><th>Container startet nicht, Meldung zum Datenordner</th><td>Der Ordner gehört jemand anderem, siehe <a href="#data">Daten und Protokolle</a>.</td></tr>
    <tr><th>„Zu viele Anfragen“ für alle Nutzer</th><td>Der Proxy gibt die Client-Adresse nicht weiter. Setz <code>X-Forwarded-For</code> im Proxy und prüf <code>GHOSTDROP_TRUSTED_PROXIES</code>.</td></tr>
    <tr><th>Zustand prüfen</th><td><code>docker compose -f docker/compose.&lt;variant&gt;.yml ps</code>, ghostdrop sollte <code>healthy</code> sein.</td></tr>
  </tbody>
</table>
<p>Dieselbe Anleitung liegt als <a href="{{GH}}/blob/main/docker/README.md" rel="noopener">docker/README.md</a> im Repository.</p>
""",
f"""
<h1>Docker</h1>
<p class="lead">A small image (30 to 45 MB depending on the architecture, Alpine, Apache and PHP). The container speaks plain HTTP; a reverse proxy in front handles HTTPS.</p>
<p>It does not work without HTTPS: the encryption in the browser only works on HTTPS pages. More under <a href="{{HERE}}tls/">HTTPS and certificates</a>.</p>

<h2>Which variant fits?</h2>
<table>
  <thead><tr><th>You have</th><th>Take</th><th>File</th></tr></thead>
  <tbody>
    <tr><th>a server with ports 80 and 443 free</th><td>Traefik. Fetches and renews the certificate itself.</td><td><code class="nowrap">compose.traefik.yml</code></td></tr>
    <tr><th>the same, rather with nginx</th><td>nginx-proxy with acme-companion</td><td><code class="nowrap">compose.nginx.yml</code></td></tr>
    <tr><th>a reverse proxy already</th><td>ghostdrop alone, your proxy in front</td><td><code class="nowrap">compose.proxy.yml</code></td></tr>
  </tbody>
</table>

<h2>Requirements</h2>
<ul>
  <li>A Linux server with Docker and the Compose plugin (<code>docker compose version</code>).</li>
  <li>For Traefik and nginx: a domain whose DNS record (A, with IPv6 also AAAA) points to the server.</li>
  <li>For Traefik and nginx: ports 80 and 443 reachable from the internet and not used by another service.</li>
  <li>About 50 MB of memory for ghostdrop, plus the proxy.</li>
</ul>

<h2 id="traefik">Quick start with Traefik</h2>
{DK_START('traefik')}
<p>After about a minute ghostdrop answers at <code>https://&lt;your domain&gt;/</code>. Traefik fetches the certificate on the first request, redirects http to https and renews the certificate itself.</p>

<h2 id="nginx">Quick start with nginx</h2>
{DK_START('nginx')}
<p><code>acme-companion</code> fetches the certificate within the first minute or two. Until then nginx answers https with an error. <code>docker compose -f docker/compose.nginx.yml logs -f acme-companion</code> shows the progress.</p>

<h2 id="proxy">Behind an existing reverse proxy</h2>
{DK_PROXY}
<p>The container then listens on <code>127.0.0.1:8080</code>. Set up a host for your domain in your proxy that points there.</p>
<ul>
  <li><strong>nginx:</strong> the block below, complete in <code>docker/nginx.example.conf</code>.</li>
  <li><strong>Caddy:</strong> three lines, see <code>docker/Caddyfile.example</code>.</li>
  <li><strong>Nginx Proxy Manager:</strong> create a proxy host with the target <code>http://&lt;server&gt;:8080</code>, SSL with Let's Encrypt, and enter <code>access_log off;</code> under “Advanced”.</li>
  <li><strong>Cloudflare Tunnel:</strong> public hostname to <code>http://&lt;server&gt;:8080</code>.</li>
</ul>
{DK_NGINX}
<p>If the proxy runs on another machine, set <code>GHOSTDROP_BIND</code> in <code>docker/.env</code> to this server's LAN address and <code>GHOSTDROP_TRUSTED_PROXIES</code> to the proxy's address. Start with <code>--env-file docker/.env</code>.</p>

<h2>Settings</h2>
<p>All of them live in <code>docker/.env</code>; a commented template is <code>docker/.env.example</code>. After a change run the same <code>docker compose … up -d</code> again.</p>
{dk_vars(False)}
<p>On top come ghostdrop's own settings, all optional: <code>GHOSTDROP_TTL_OPTIONS</code>, <code>GHOSTDROP_POW_BITS</code>, <code>GHOSTDROP_RATE_WRITE</code>, <code>GHOSTDROP_RATE_READ</code> and <code>GHOSTDROP_RECEIPT_DAYS</code>. Their meaning is under <a href="{{HERE}}configuration/">Configuration</a>.</p>

<h2>Client address and limit</h2>
<p>ghostdrop limits requests per client. Behind a proxy the container only sees the proxy's address. So it reads the real one from <code>X-Forwarded-For</code>, but only when the request comes from a proxy in <code>GHOSTDROP_TRUSTED_PROXIES</code>.</p>
<ul>
  <li>The variants with Traefik and nginx work as they are.</li>
  <li>By default every private network counts as trusted. Someone who reaches the container directly from your LAN can claim any address. Where possible, enter only the address of your proxy.</li>
  <li>If the proxy does not pass the header on, all visitors count as one and hit the limit together.</li>
</ul>

<h2 id="data">Data and logs</h2>
<ul>
  <li>The encrypted entries live in the volume <code>data</code> under <code>/var/lib/ghostdrop</code>. A backup is hardly worth it: after 7 days at most everything has expired.</li>
  <li>If you mount a folder of your own instead of the volume, the container takes it over at start when it is empty. If a non-empty folder belongs to someone else, the start stops with a message. The first command below fixes that.</li>
  <li>ghostdrop writes no access log, and the error log (<code>docker logs</code>) holds no client addresses. Traefik writes no access log by default; in the nginx variant it is switched off. With a proxy of your own, switch it off for this host yourself.</li>
  <li>Links to an imprint and a privacy notice live in <code>config.js</code> (<code>imprint</code>, <code>privacy</code>). In the container, mount a file of your own for that: <code>- ./config.js:/var/www/html/config.js:ro</code> under <code>volumes</code> of the <code>ghostdrop</code> service.</li>
  <li>The API clears expired entries along the way. If that should happen on schedule, call the second command from cron.</li>
</ul>
{DK_CHOWN}
{DK_CLEAN}

<h2>Updates</h2>
{DK_UPDATE}
<p>Open secrets are kept.</p>

<h2>Container security</h2>
<ul>
  <li>The container runs without privileges it does not need (<code>cap_drop: ALL</code>, four single ones back), with <code>no-new-privileges</code> and a 256 MB memory limit. Apache works as the user <code>apache</code>; only the start process is root.</li>
  <li>The image holds Alpine, Apache and the PHP core with ctype and OPcache. There is no compiler and no curl.</li>
  <li>PHP may not start programs and may not open URLs.</li>
  <li>Traefik and nginx-proxy read the Docker socket to find the containers. That is usual for both, but gives them far-reaching insight into the host. If you do not want that, put a socket proxy in between or use <code>compose.proxy.yml</code>.</li>
</ul>

<h2>Troubleshooting</h2>
<table>
  <thead><tr><th>Problem</th><th>Cause and fix</th></tr></thead>
  <tbody>
    <tr><th>Page loads, sending fails at once</th><td>The page runs without HTTPS. WebCrypto needs HTTPS or <code>localhost</code>.</td></tr>
    <tr><th>No certificate</th><td>The DNS record does not point to the server, or port 80 or 443 cannot be reached from outside. Look at the logs of <code>traefik</code> or <code>acme-companion</code>.</td></tr>
    <tr><th><code>address already in use</code></th><td>Another service uses port 80 or 443. Stop it or use <code>compose.proxy.yml</code>.</td></tr>
    <tr><th>Container does not start, message about the data folder</th><td>The folder belongs to someone else, see <a href="#data">Data and logs</a>.</td></tr>
    <tr><th>“Too many requests” for all users</th><td>The proxy does not pass the client address on. Set <code>X-Forwarded-For</code> in the proxy and check <code>GHOSTDROP_TRUSTED_PROXIES</code>.</td></tr>
    <tr><th>Checking the state</th><td><code>docker compose -f docker/compose.&lt;variant&gt;.yml ps</code>; ghostdrop should be <code>healthy</code>.</td></tr>
  </tbody>
</table>
<p>The same guide is in the repository as <a href="{{GH}}/blob/main/docker/README.md" rel="noopener">docker/README.md</a>.</p>
""")
