
# ------------------------------------------------------------------ overview
doc('', 'Überblick', 'Overview',
 'ghostdrop documentation: hand over passwords and keys through links that work once, with a post-quantum request mode.',
'''
<h1>Doku</h1>
<p class="lead">ghostdrop übergibt ein Passwort, einen PSK oder einen API-Key über einen Link, der nur einmal funktioniert. Verschlüsselt wird im Browser, der Server sieht nur verschlüsselten Text.</p>

<h2>Zwei Wege</h2>
<table>
  <thead><tr><th></th><th>Senden</th><th>Anfordern</th></tr></thead>
  <tbody>
    <tr><th>Wann</th><td>Du hast das Geheimnis und gibst es weiter.</td><td>Du brauchst ein Geheimnis von jemandem.</td></tr>
    <tr><th>Im Link steht</th><td>Kennung und Schlüssel</td><td>Kennung und Prüfcode, kein Schlüssel</td></tr>
    <tr><th>Mitlesen des Links</th><td>Mit Passwort folgenlos für den Inhalt, ohne Passwort lesbar</td><td>zwecklos</td></tr>
    <tr><th>Schutz vor Quantencomputern</th><td>hängt am Weg, den der Link nimmt</td><td>ja, durch X-Wing</td></tr>
    <tr><th>Anleitung</th><td><a href="{HERE}send/">Senden</a></td><td><a href="{HERE}request/">Anfordern</a></td></tr>
  </tbody>
</table>

<h2>Der Weg eines Geheimnisses</h2>
<p><img class="docs-figure" src="{UP}img/flow-de.svg" width="480" height="304" alt="Zeichnung: Der Browser des Absenders verschlüsselt, der Server speichert nur verschlüsselten Text, der Link reist getrennt per Mail, Chat oder Messenger, der Browser des Empfängers entschlüsselt, danach löscht der Server."></p>
<ol>
  <li>Dein Browser verschlüsselt das Geheimnis, bevor er etwas sendet.</li>
  <li>Der Server speichert den verschlüsselten Text mit einer Ablaufzeit.</li>
  <li>Du gibst den Link weiter. Der Schlüssel steht hinter dem <code>#</code>, diesen Teil überträgt kein Browser an einen Server.</li>
  <li>Der Empfänger öffnet den Link. Sein Browser holt den Text, der Server löscht seine Kopie, der Browser entschlüsselt.</li>
</ol>

<h2>In drei Schritten</h2>
<ol>
  <li>Öffne <a href="{UP}">das Tool</a>, tipp das Geheimnis ein und klick auf „Link erzeugen“.</li>
  <li>Schick den Link per Mail oder Chat und das Passwort auf einem anderen Weg.</li>
  <li>Sieh unter „Deine gesendeten Geheimnisse“ nach, wann der Link geöffnet wurde.</li>
</ol>

<h2>Was es sonst noch gibt</h2>
<ul>
  <li><a href="{HERE}cli/">Kommandozeile</a>: senden, öffnen und anfordern aus dem Terminal und aus Skripten.</li>
  <li><a href="{HERE}chat/">Slack, Teams und Co.</a>: was mit Links im Chat passiert und wie du sie automatisch postest.</li>
  <li><a href="{HERE}api/">API</a>: eine kleine HTTP-Schnittstelle für eigene Clients.</li>
  <li><a href="{HERE}self-hosting/">Selbst betreiben</a>: auf Webspace mit PHP, bei Cloudflare oder im Docker-Container.</li>
</ul>
<p>ghostdrop ist Open Source unter Apache-2.0. Der Quelltext liegt auf <a href="{GH}" rel="noopener">GitHub</a>.</p>
''',
'''
<h1>Docs</h1>
<p class="lead">ghostdrop hands over a password, a pre-shared key or an API key through a link that works only once. Encryption happens in the browser, the server sees encrypted text only.</p>

<h2>Two routes</h2>
<table>
  <thead><tr><th></th><th>Send</th><th>Request</th></tr></thead>
  <tbody>
    <tr><th>When</th><td>You have the secret and pass it on.</td><td>You need a secret from someone.</td></tr>
    <tr><th>The link holds</th><td>an id and the key</td><td>an id and a check code, no key</td></tr>
    <tr><th>Reading the link</th><td>With a password the content stays safe, without one it is readable</td><td>pointless</td></tr>
    <tr><th>Protection against quantum computers</th><td>depends on how the link travels</td><td>yes, through X-Wing</td></tr>
    <tr><th>Guide</th><td><a href="{HERE}send/">Send</a></td><td><a href="{HERE}request/">Request</a></td></tr>
  </tbody>
</table>

<h2>The path of a secret</h2>
<p><img class="docs-figure" src="{UP}img/flow-en.svg" width="480" height="304" alt="Drawing: the sender's browser encrypts, the server stores encrypted text only, the link travels separately by mail, chat or messenger, the recipient's browser decrypts, then the server deletes."></p>
<ol>
  <li>Your browser encrypts the secret before it sends anything.</li>
  <li>The server stores the encrypted text with an expiry time.</li>
  <li>You pass on the link. The key sits behind the <code>#</code>, a part no browser transmits to a server.</li>
  <li>The recipient opens the link. Their browser fetches the text, the server deletes its copy, the browser decrypts.</li>
</ol>

<h2>In three steps</h2>
<ol>
  <li>Open <a href="{UP}">the tool</a>, type the secret and click “Create link”.</li>
  <li>Send the link by mail or chat and the password by another route.</li>
  <li>Check under “Your sent secrets” when the link was opened.</li>
</ol>

<h2>What else there is</h2>
<ul>
  <li><a href="{HERE}cli/">Command line</a>: send, open and request from the terminal and from scripts.</li>
  <li><a href="{HERE}chat/">Slack, Teams and others</a>: what happens to links in a chat and how to post them automatically.</li>
  <li><a href="{HERE}api/">API</a>: a small HTTP interface for your own clients.</li>
  <li><a href="{HERE}self-hosting/">Run it yourself</a>: on web space with PHP, on Cloudflare or in a Docker container.</li>
</ul>
<p>ghostdrop is open source under Apache-2.0. The source is on <a href="{GH}" rel="noopener">GitHub</a>.</p>
''')

# ---------------------------------------------------------------------- send
doc('send', 'Senden', 'Send',
 'Send a secret with ghostdrop: password options, validity, read receipt.',
'''
<h1>Senden</h1>
<p class="lead">Du hast das Geheimnis und willst es jemandem geben.</p>
<ol>
  <li>Tipp das Geheimnis ein. Erlaubt ist Text bis 10.000 Bytes.</li>
  <li>Wähl das Passwort zum Entschlüsseln (siehe unten).</li>
  <li>Wähl die Gültigkeit: So lange liegt das Geheimnis höchstens auf dem Server.</li>
  <li>Klick auf „Link erzeugen“.</li>
  <li>Gib Link und Passwort auf zwei verschiedenen Wegen weiter, zum Beispiel den Link per Mail und das Passwort am Telefon.</li>
</ol>

<h2>Passwort zum Entschlüsseln</h2>
<table>
  <thead><tr><th>Auswahl</th><th>Was passiert</th><th>Wofür</th></tr></thead>
  <tbody>
    <tr><th>Automatisch erzeugen</th><td>ghostdrop erzeugt 16 Zeichen in vier Gruppen und zeigt sie getrennt vom Link an.</td><td>Standard. Wer nur den Link mitliest, kann nichts lesen.</td></tr>
    <tr><th>Eigenes Passwort</th><td>Du tippst ein Passwort, das der Empfänger schon kennt oder das ihr verabredet.</td><td>Wenn es einen gemeinsamen Begriff gibt. Wähl ihn lang.</td></tr>
    <tr><th>Ohne Passwort</th><td>Der Link allein genügt.</td><td>Nur wenn der Weg des Links sicher ist oder das Geheimnis wenig wert.</td></tr>
  </tbody>
</table>
<p>Das Passwort verlässt deinen Browser nicht. Es geht in die Ableitung des Schlüssels ein, der Server kann es nicht prüfen und nicht zurücksetzen.</p>

<h2 id="link">Was im Link steht</h2>
<p><img class="docs-figure" src="{UP}img/link.svg" width="360" height="96" alt="Ein Einmal-Link in drei Teilen: Adresse der Instanz, dahinter nach dem Zeichen # die Kennung und der Schlüssel."></p>
<ol>
  <li><strong>Adresse der Instanz.</strong> Nur diesen Teil sendet der Browser beim Aufruf an den Server.</li>
  <li><strong>Kennung.</strong> Sie steht schon hinter dem <code>#</code>. Die Seite fragt damit den verschlüsselten Text ab, sobald der Empfänger auf „Geheimnis anzeigen“ klickt.</li>
  <li><strong>Schlüssel.</strong> Er verlässt den Browser nicht und entschlüsselt dort.</li>
</ol>
<p>Die gestrichelte Linie markiert das <code>#</code>: Alles rechts davon überträgt kein Browser von sich aus. Ein Anfrage-Link sieht genauso aus, beginnt aber mit <code>#r</code> und trägt an dritter Stelle den Prüfcode statt eines Schlüssels.</p>

<h2>Was der Empfänger sieht</h2>
<p>Er öffnet den Link und sieht zuerst nur einen Knopf. Erst der Klick auf „Geheimnis anzeigen“ holt den verschlüsselten Text ab. In diesem Moment löscht der Server seine Kopie. Danach fragt die Seite nach dem Passwort, falls eines gesetzt ist. Ein falsches Passwort kann er beliebig oft korrigieren, solange die Seite offen bleibt.</p>
<p>Ein zweiter Aufruf desselben Links zeigt: nicht mehr vorhanden. Der Server sagt dabei nicht, ob das Geheimnis abgerufen wurde oder abgelaufen ist.</p>

<h2 id="receipt">Lesebestätigung</h2>
<p>Unter „Deine gesendeten Geheimnisse“ steht zu jedem Link, ob er noch wartet, wann er geöffnet wurde oder ob er ungeöffnet abgelaufen ist. Der Server merkt sich dafür nur den Zeitpunkt des Abrufs, nichts über den Abrufenden.</p>
<ul>
  <li>Die Liste liegt nur in diesem Browser. Sie enthält weder das Geheimnis noch den Link.</li>
  <li>Die Bestätigung bleibt nach Ablauf des Geheimnisses noch 7 Tage abrufbar (einstellbar vom Betreiber).</li>
  <li>Sie sagt, dass jemand abgerufen hat, aber nicht wer. Meldet dein Empfänger „schon verbraucht“, obwohl er es nicht war, dann behandle das Geheimnis als bekannt und ändere es.</li>
</ul>

<h2 id="revoke">Zurückrufen</h2>
<p>Falscher Empfänger, falsches Passwort eingefügt? Solange niemand den Link geöffnet hat, löschst du das Geheimnis in derselben Liste mit „Zurückrufen“ vom Server. Der Link führt danach ins Leere.</p>
<ul>
  <li>Zurückrufen geht nur aus dem Browser, der gesendet hat. Nur dort liegt der Nachweis, dass das Geheimnis von dir stammt.</li>
  <li>Wurde der Link schon geöffnet, ist es zu spät. Die Liste zeigt dir dann den Zeitpunkt des Abrufs.</li>
  <li>Wer den Link nach dem Zurückrufen öffnet, sieht dasselbe wie bei einem verbrauchten oder abgelaufenen Link.</li>
  <li>„Aus Liste entfernen“ löscht nur den Eintrag in deinem Browser. Das Geheimnis auf dem Server bleibt davon unberührt.</li>
</ul>

<h2>Grenzen</h2>
<ul>
  <li>Nur Text, höchstens 10.000 Bytes. Dateien überträgt ghostdrop nicht.</li>
  <li>Jeder Link funktioniert genau einmal. Für zwei Empfänger erzeugst du zwei Links.</li>
  <li>Die wählbaren Gültigkeiten legt der Betreiber fest, im Standard 1 Stunde, 1 Tag und 7 Tage.</li>
</ul>
''',
'''
<h1>Send</h1>
<p class="lead">You have the secret and want to give it to someone.</p>
<ol>
  <li>Type the secret. Text of up to 10,000 bytes is allowed.</li>
  <li>Choose the password for decryption (see below).</li>
  <li>Choose the validity: the longest the secret stays on the server.</li>
  <li>Click “Create link”.</li>
  <li>Pass on the link and the password by two different routes, for example the link by mail and the password on the phone.</li>
</ol>

<h2>Password for decryption</h2>
<table>
  <thead><tr><th>Choice</th><th>What happens</th><th>Good for</th></tr></thead>
  <tbody>
    <tr><th>Generate automatically</th><td>ghostdrop generates 16 characters in four groups and shows them apart from the link.</td><td>The default. Someone who only reads the link cannot read the content.</td></tr>
    <tr><th>Own password</th><td>You type a password the recipient already knows or that you agree on.</td><td>When you share a phrase. Make it long.</td></tr>
    <tr><th>No password</th><td>The link alone is enough.</td><td>Only when the route of the link is safe or the secret is worth little.</td></tr>
  </tbody>
</table>
<p>The password does not leave your browser. It goes into the key derivation; the server can neither check nor reset it.</p>

<h2 id="link">What the link holds</h2>
<p><img class="docs-figure" src="{UP}img/link.svg" width="360" height="96" alt="A one-time link in three parts: the address of the instance, then after the # sign the id and the key."></p>
<ol>
  <li><strong>Address of the instance.</strong> This is the only part the browser sends to the server when the link is opened.</li>
  <li><strong>Id.</strong> It already sits behind the <code>#</code>. The page uses it to fetch the encrypted text once the recipient clicks “Show secret”.</li>
  <li><strong>Key.</strong> It does not leave the browser and decrypts there.</li>
</ol>
<p>The dashed line marks the <code>#</code>: no browser transmits anything to its right on its own. A request link looks the same, but starts with <code>#r</code> and carries the check code in third place instead of a key.</p>

<h2>What the recipient sees</h2>
<p>They open the link and first see a single button. Only the click on “Show secret” fetches the encrypted text. At that moment the server deletes its copy. Then the page asks for the password if one was set. A wrong password can be corrected as often as needed while the page stays open.</p>
<p>A second visit to the same link shows: no longer there. The server does not say whether the secret was fetched or has expired.</p>

<h2 id="receipt">Read receipt</h2>
<p>“Your sent secrets” shows for each link whether it is still waiting, when it was opened or whether it expired unopened. For this the server keeps only the time of the fetch, nothing about who fetched.</p>
<ul>
  <li>The list exists only in this browser. It holds neither the secret nor the link.</li>
  <li>The receipt stays available for 7 days after the secret's expiry (the operator can change that).</li>
  <li>It tells you that someone fetched the secret, not who. If your recipient reports “already used” and it was not them, treat the secret as known and change it.</li>
</ul>

<h2 id="revoke">Revoking</h2>
<p>Wrong recipient, wrong password pasted? As long as nobody has opened the link, “Revoke” in the same list deletes the secret from the server. After that the link leads nowhere.</p>
<ul>
  <li>Revoking works only from the browser that sent the secret. Only that browser holds the proof that the secret is yours.</li>
  <li>If the link has been opened, it is too late. The list then shows you the time of the fetch.</li>
  <li>Someone who opens the link after a revoke sees the same as for a used or expired link.</li>
  <li>“Remove from list” only deletes the entry in your browser. The secret on the server stays as it is.</li>
</ul>

<h2>Limits</h2>
<ul>
  <li>Text only, at most 10,000 bytes. ghostdrop does not transfer files.</li>
  <li>Each link works exactly once. For two recipients create two links.</li>
  <li>The operator sets the validities on offer, by default 1 hour, 1 day and 7 days.</li>
</ul>
''')

# ------------------------------------------------------------------- request
doc('request', 'Anfordern', 'Request',
 'Request a secret with ghostdrop: a link without a key, protected by X-Wing against quantum computers.',
'''
<h1>Anfordern</h1>
<p class="lead">Du brauchst ein Geheimnis von jemandem. Der Link, den du verschickst, enthält keinen Schlüssel. Mitlesen ist also zwecklos.</p>
<ol>
  <li>Wechsle auf „Anfordern“ und erzeuge einen Anfrage-Link. Eine Notiz hilft dir, die Anfrage später wiederzuerkennen. Sie bleibt in deinem Browser.</li>
  <li>Schick den Link an die Person, die das Geheimnis hat, auf jedem beliebigen Weg.</li>
  <li>Die Person öffnet den Link, tippt das Geheimnis ein und sendet es ab. Ihr Browser verschlüsselt es für deinen Schlüssel.</li>
  <li>Öffne die Antwort unter „Deine Anfragen“, in demselben Browser auf demselben Gerät. Der Server löscht sie beim Abholen.</li>
</ol>

<h2>Warum dieser Weg sicherer ist</h2>
<p>Dein Browser erzeugt für jede Anfrage ein Schlüsselpaar. Der öffentliche Schlüssel geht zum Server, der private bleibt bei dir. Im Link steht nur eine Kennung und ein Prüfcode über den öffentlichen Schlüssel. Wer den Link abfängt, kann damit höchstens selbst etwas an dich senden.</p>
<p>Das Schlüsselpaar ist X-Wing: ML-KEM-768 kombiniert mit X25519. Die Antwort bleibt auch dann vertraulich, wenn jemand den gesamten Verkehr heute aufzeichnet und ihn später mit einem Quantencomputer angreift.</p>

<h2>Was dabei passiert</h2>
<p><img class="docs-figure" src="{UP}img/request-de.svg" width="360" height="250" alt="Ablauf einer Anfrage zwischen dir, dem Server und dem Absender in fünf Schritten, die Liste darunter beschreibt sie."></p>
<ol>
  <li>Dein Browser erzeugt ein Schlüsselpaar. Der öffentliche Schlüssel geht zum Server, der private bleibt bei dir.</li>
  <li>Du verschickst den Anfrage-Link per Mail oder Chat, am Server vorbei. Er enthält nur Kennung und Prüfcode.</li>
  <li>Der Browser des Absenders holt den öffentlichen Schlüssel und prüft ihn gegen den Prüfcode aus dem Link.</li>
  <li>Er verschlüsselt das Geheimnis für diesen Schlüssel und legt es auf dem Server ab.</li>
  <li>Du holst die Antwort ab. Der Server löscht sie, dein Browser entschlüsselt mit dem privaten Schlüssel.</li>
</ol>

<h2 id="check">Der Prüfcode</h2>
<p>Zu jeder Anfrage zeigt ghostdrop einen Prüfcode, auf beiden Seiten denselben. Der Browser des Absenders prüft den Schlüssel vom Server automatisch gegen den Code im Link und verschlüsselt nicht, wenn er nicht passt.</p>
<p>Offen bleibt ein Fall: Jemand tauscht den ganzen Link aus, bevor er ankommt, und schiebt seinen eigenen unter. Dagegen hilft ein Vergleich des Prüfcodes am Telefon. Bei einem wertvollen Geheimnis lohnt sich diese halbe Minute.</p>

<h2>Wo der private Schlüssel liegt</h2>
<ul>
  <li>Im lokalen Speicher deines Browsers, bis du die Antwort geöffnet oder die Anfrage zurückgezogen hast.</li>
  <li>Löschst du die Browserdaten oder wechselst das Gerät, kann niemand die Antwort mehr öffnen, auch du nicht.</li>
  <li>In privaten Fenstern verschwindet der Schlüssel beim Schließen. Erzeuge Anfragen in einem normalen Fenster.</li>
</ul>

<h2>Zurückziehen</h2>
<p>Unter „Deine Anfragen“ kannst du eine Anfrage zurückziehen. Der Server löscht sie und eine schon eingegangene Antwort, der Link funktioniert nicht mehr.</p>
''',
'''
<h1>Request</h1>
<p class="lead">You need a secret from someone. The link you send holds no key, so intercepting it is pointless.</p>
<ol>
  <li>Switch to “Request” and create a request link. A note helps you recognise the request later. It stays in your browser.</li>
  <li>Send the link to the person who has the secret, by any route.</li>
  <li>That person opens the link, types the secret and sends it. Their browser encrypts it for your key.</li>
  <li>Open the answer under “Your requests”, in the same browser on the same device. The server deletes it when you collect it.</li>
</ol>

<h2>Why this route is safer</h2>
<p>Your browser generates a key pair for every request. The public key goes to the server, the private key stays with you. The link holds only an id and a check code over the public key. Someone who intercepts the link can at most send something to you.</p>
<p>The key pair is X-Wing: ML-KEM-768 combined with X25519. The answer stays confidential even if someone records all traffic today and attacks it with a quantum computer later.</p>

<h2>What happens</h2>
<p><img class="docs-figure" src="{UP}img/request-en.svg" width="360" height="250" alt="Sequence of a request between you, the server and the sender in five steps; the list below describes them."></p>
<ol>
  <li>Your browser generates a key pair. The public key goes to the server, the private key stays with you.</li>
  <li>You send the request link by mail or chat, past the server. It holds only an id and the check code.</li>
  <li>The sender's browser fetches the public key and checks it against the check code from the link.</li>
  <li>It encrypts the secret for that key and stores it on the server.</li>
  <li>You collect the answer. The server deletes it, your browser decrypts with the private key.</li>
</ol>

<h2 id="check">The check code</h2>
<p>ghostdrop shows a check code for every request, the same on both sides. The sender's browser checks the key from the server against the code in the link on its own and refuses to encrypt if they differ.</p>
<p>One case remains: someone replaces the whole link before it arrives and puts in their own. Comparing the check code on the phone guards against that. For a valuable secret that half minute is well spent.</p>

<h2>Where the private key lives</h2>
<ul>
  <li>In your browser's local storage until you have opened the answer or withdrawn the request.</li>
  <li>If you clear the browser data or switch devices, nobody can open the answer any more, including you.</li>
  <li>In private windows the key is gone when you close them. Create requests in a normal window.</li>
</ul>

<h2>Withdrawing</h2>
<p>Under “Your requests” you can withdraw a request. The server deletes it and any answer that has arrived, and the link stops working.</p>
''')

# ------------------------------------------------------------------ security
doc('security', 'Sicherheit', 'Security',
 'What ghostdrop protects against, where its limits are and how to use it safely.',
'''
<h1>Sicherheit</h1>
<p class="lead">Was ghostdrop schützt, wo die Grenzen liegen und worauf du selbst achten musst.</p>

<h2 id="sicher">Sicher benutzen</h2>
<ul>
  <li>Gib das Passwort nie auf demselben Weg weiter wie den Link. Sonst hat ein Mitleser beides.</li>
  <li>Meldet der Empfänger, dass der Link schon verbraucht ist, dann hat ihn jemand vor ihm geöffnet. Behandle das Geheimnis als bekannt und ändere es.</li>
  <li>Traust du dem Kanal nicht, dann lass den Empfänger <a href="{HERE}request/">anfordern</a>.</li>
  <li>Ändere ein übergebenes Passwort dort, wo es geht, nach der ersten Anmeldung. ghostdrop schützt die Übergabe, nicht die Zeit danach.</li>
</ul>

<h2 id="schutz">Was geschützt ist</h2>
<dl>
  <dt>Jemand liest die Festplatte oder die Backups des Servers</dt>
  <dd>Er sieht verschlüsselten Text, Ablaufzeiten, bei Anfragen den öffentlichen Schlüssel und für die Lesebestätigung den Zeitpunkt des Abrufs. Lesen kann er nichts davon.</dd>
  <dt>Jemand liest den Link beim Senden mit</dt>
  <dd>Mit Passwort kann er den Link verbrauchen, das Geheimnis aber nicht lesen. Ohne Passwort kann er es lesen. In beiden Fällen findet der Empfänger es nicht mehr vor, und du siehst den Abruf in deiner Liste.</dd>
  <dt>Jemand liest den Anfrage-Link mit</dt>
  <dd>Er erfährt nichts. Im Link steht nur eine Kennung und der Prüfcode eines öffentlichen Schlüssels.</dd>
  <dt>Jemand schneidet heute mit und hat später einen Quantencomputer</dt>
  <dd>Beim Anfordern hält X-Wing (ML-KEM-768 und X25519) die Antwort vertraulich. Beim Senden reist der Schlüssel im Link, es kommt also darauf an, wie du den Link verschickt hast.</dd>
  <dt>Link-Vorschauen und Mail-Scanner öffnen den Link</dt>
  <dd>Sie verbrauchen ihn nicht. Erst der Klick auf „Geheimnis anzeigen“ ruft das Geheimnis ab.</dd>
  <dt>Fremde Skripte auf der Seite</dt>
  <dd>Gibt es nicht. Die Content-Security-Policy erlaubt nur Skripte von derselben Adresse, es gibt kein Captcha, keine Statistik und keine Schrift von fremden Servern.</dd>
</dl>

<h2 id="grenzen">Grenzen</h2>
<ul>
  <li>Ein Betreiber, der verändertes JavaScript ausliefert, kann alles lesen. Das gilt für jede Webseite, die im Browser verschlüsselt. Die Content-Security-Policy der Seite sperrt fremde und eingeschleuste Skripte aus, aber der Betreiber liefert Policy und Skripte selbst. Vertraust du dem Betreiber nicht, dann <a href="{HERE}self-hosting/">betreib eine eigene Instanz</a> oder nimm die <a href="{HERE}cli/">Kommandozeile</a>: Dort läuft der Code von deiner Platte, nicht vom Server.</li>
  <li>Wer den Anfrage-Link austauschen kann, bevor er ankommt, kann einen eigenen unterschieben. Dagegen hilft der <a href="{HERE}request/#check">Prüfcode</a>.</li>
  <li>Der private Schlüssel einer Anfrage liegt unverschlüsselt im lokalen Speicher des Browsers, bis die Antwort geöffnet ist.</li>
  <li>Ein schwaches eigenes Passwort schützt wenig. Wer den Link hat, kann den verschlüsselten Text abrufen und Passwörter in Ruhe durchprobieren. Das erzeugte Passwort ist dafür lang genug.</li>
  <li>Die Lesebestätigung sagt, dass jemand abgerufen hat, aber nicht wer.</li>
  <li>Schadsoftware auf dem Gerät des Absenders oder Empfängers liest mit. Dagegen hilft keine Verschlüsselung auf dem Transportweg.</li>
  <li>ghostdrop hat kein unabhängiges Sicherheits-Audit. X-Wing ist noch ein Entwurf bei der IETF.</li>
</ul>

<h2>Was der Server über dich weiß</h2>
<ul>
  <li>Kein Konto, keine Cookies, keine Zugriffsstatistik.</li>
  <li>Für das Limit pro Anschluss bildet der Server aus der IP-Adresse eine Prüfsumme mit einem geheimen Schlüssel, die stündlich wechselt. Die Adresse selbst speichert er nicht.</li>
  <li>Text wird vor dem Verschlüsseln auf ein Vielfaches von 256 Bytes aufgefüllt. Der Server kann ein kurzes Passwort nicht von einem langen Schlüssel unterscheiden.</li>
</ul>

<h2>Sicherheitslücken melden</h2>
<p>Melde sie vertraulich, wie in der <a href="{GH}/blob/main/SECURITY.md" rel="noopener">SECURITY.md</a> beschrieben, nicht als öffentliches Issue.</p>
''',
'''
<h1>Security</h1>
<p class="lead">What ghostdrop protects, where the limits are and what you have to take care of yourself.</p>

<h2 id="safe">Using it safely</h2>
<ul>
  <li>Do not pass on the password the same way as the link. Otherwise someone reading along has both.</li>
  <li>If the recipient reports that the link has already been used, someone opened it before them. Treat the secret as known and change it.</li>
  <li>If you do not trust the channel, have the recipient send a <a href="{HERE}request/">request</a>.</li>
  <li>Where possible, change a handed-over password after the first login. ghostdrop protects the handover, not the time after it.</li>
</ul>

<h2 id="protects">What is protected</h2>
<dl>
  <dt>Someone reads the server's disk or backups</dt>
  <dd>They see encrypted text, expiry times, for requests the public key, and for the read receipt the time of the fetch. They cannot read any of the content.</dd>
  <dt>Someone reads the link in send mode</dt>
  <dd>With a password they can use the link up but cannot read the secret. Without a password they can read it. Either way the recipient finds it gone, and you see the fetch in your list.</dd>
  <dt>Someone reads the request link</dt>
  <dd>They learn nothing. The link holds only an id and the check code of a public key.</dd>
  <dt>Someone records traffic today and owns a quantum computer later</dt>
  <dd>In request mode X-Wing (ML-KEM-768 and X25519) keeps the answer confidential. In send mode the key travels in the link, so it depends on how you sent the link.</dd>
  <dt>Link previews and mail scanners open the link</dt>
  <dd>They do not use it up. Only the click on “Show secret” fetches the secret.</dd>
  <dt>Third-party scripts on the page</dt>
  <dd>There are none. The Content Security Policy allows scripts from the same address only; there is no captcha, no analytics and no font from another server.</dd>
</dl>

<h2 id="limits">Limits</h2>
<ul>
  <li>An operator who serves changed JavaScript can read everything. That holds for every web page that encrypts in the browser. The page's Content Security Policy keeps out third-party and injected scripts, but the operator serves both the policy and the scripts. If you do not trust the operator, <a href="{HERE}self-hosting/">run your own instance</a> or use the <a href="{HERE}cli/">command line</a>: there the code runs from your disk, not from the server.</li>
  <li>Someone who can replace the request link before it arrives can put in a link of their own. The <a href="{HERE}request/#check">check code</a> guards against that.</li>
  <li>The private key of a request sits unencrypted in the browser's local storage until the answer has been opened.</li>
  <li>A weak password of your own protects little. Someone who has the link can fetch the encrypted text and try passwords at leisure. The generated password is long enough for that.</li>
  <li>The read receipt tells you that someone fetched the secret, not who.</li>
  <li>Malware on the sender's or recipient's device reads along. No encryption in transit helps against that.</li>
  <li>ghostdrop has had no independent security audit. X-Wing is still a draft at the IETF.</li>
</ul>

<h2>What the server knows about you</h2>
<ul>
  <li>No account, no cookies, no access statistics.</li>
  <li>For the limit per connection the server turns the IP address into a keyed checksum that changes every hour. It does not store the address itself.</li>
  <li>Text is padded to a multiple of 256 bytes before encryption. The server cannot tell a short password from a long key.</li>
</ul>

<h2>Reporting security problems</h2>
<p>Report it in private as described in <a href="{GH}/blob/main/SECURITY.md" rel="noopener">SECURITY.md</a>, not as a public issue.</p>
''')

# ----------------------------------------------------------------------- cli
CLI_INSTALL = code('''
git clone https://github.com/r33net/ghostdrop
cd ghostdrop
npm link            # makes the command "ghostdrop" available
ghostdrop --help
''')
CLI_SEND = code('''
# from a pipe
echo -n "hunter2" | ghostdrop send

# from a file, valid for one hour
ghostdrop send --file psk.txt --ttl 1h

# typed into a hidden prompt
ghostdrop send
''')
CLI_SEND_OUT = code('''
Link:     https://ghostdrop.de/#s/Gf…Tg/8vK…Qw
Password: dnyv-2kvz-27w5-pgur

Pass link and password on by two different routes.
Valid until 2026-12-11T22:00:00Z, opens once.
''')
CLI_OPEN = code('''
ghostdrop open 'https://ghostdrop.de/#s/Gf…Tg/8vK…Qw'
''')
CLI_REQUEST = code('''
ghostdrop request --note "PSK tunnel partner X"
ghostdrop answer 'https://ghostdrop.de/#r/Ae…dQ/b3…9A' < psk.txt     # the other side
ghostdrop collect
''')
CLI_SCRIPT = code('''
link=$(pwgen 32 1 | ghostdrop send --no-password --ttl 1h --json | jq -r .link)
''')
CLI_OWN = code('''
export GHOSTDROP_SERVER=https://secrets.example.org
''')
doc('cli', 'Kommandozeile', 'Command line',
 'The ghostdrop command-line tool: send, open, request and collect secrets from a terminal or a script.',
f'''
<h1>Kommandozeile</h1>
<p class="lead">Dasselbe wie im Browser, aus dem Terminal und aus Skripten. Ein Link von der Kommandozeile öffnet sich im Browser und umgekehrt.</p>

<h2>Installieren</h2>
<p>Du brauchst Node.js 20 oder neuer. Weitere Pakete lädt das Werkzeug nicht nach.</p>
{CLI_INSTALL}
<p>Ohne <code>npm link</code> geht es auch: <code>node cli/ghostdrop.mjs --help</code>.</p>

<h2>Senden</h2>
<p>Das Geheimnis kommt über die Standardeingabe, aus einer Datei oder aus einer verdeckten Eingabe. Als Argument nimmt das Werkzeug es nicht an, weil es sonst im Verlauf der Shell und in der Prozessliste stünde.</p>
{CLI_SEND}
{CLI_SEND_OUT}
<table>
  <thead><tr><th>Option</th><th>Bedeutung</th></tr></thead>
  <tbody>
    <tr><th><code>--ttl 1h|1d|7d</code></th><td>Gültigkeit, Standard 1 Tag. Auch Sekunden sind möglich.</td></tr>
    <tr><th><code>--no-password</code></th><td>Kein Passwort, der Link allein genügt.</td></tr>
    <tr><th><code>--ask-password</code></th><td>Eigenes Passwort verdeckt eintippen.</td></tr>
    <tr><th><code>--file &lt;Pfad&gt;</code></th><td>Geheimnis aus einer Datei lesen.</td></tr>
    <tr><th><code>--notify</code></th><td>Link an einen Webhook posten, siehe <a href="{{HERE}}chat/">Slack, Teams und Co.</a></td></tr>
    <tr><th><code>--json</code></th><td>Ausgabe für Skripte.</td></tr>
  </tbody>
</table>

<h2>Öffnen</h2>
{CLI_OPEN}
<p>Setz den Link in einfache Anführungszeichen, sonst deutet die Shell das <code>#</code>. Braucht der Link ein Passwort, fragt das Werkzeug danach oder nimmt es aus <code>GHOSTDROP_PASSWORD</code>. Der Server hat das Geheimnis dann schon gelöscht: Bei einem Tippfehler fragt das Werkzeug erneut, statt abzubrechen.</p>

<h2>Anfordern, antworten, abholen</h2>
{CLI_REQUEST}
<p><code>request</code> gibt den Anfrage-Link und den Prüfcode aus. <code>collect</code> holt alle offenen Antworten ab, mit einer Kennung nur diese eine. <code>forget &lt;Kennung&gt;</code> zieht eine Anfrage zurück.</p>

<h2>Lesebestätigung</h2>
<p><code>ghostdrop status</code> zeigt für alles, was du von diesem Rechner gesendet hast, ob es noch wartet, wann es geöffnet wurde oder ob es abgelaufen ist.</p>
<p><code>ghostdrop revoke &lt;Kennung&gt;</code> löscht ein Geheimnis vom Server, solange es niemand geöffnet hat. Die Kennung steht in der Ausgabe von <code>status</code>. Wurde der Link schon geöffnet, meldet der Befehl den Zeitpunkt und endet mit Fehlercode 1.</p>

<h2>In Skripten</h2>
{CLI_SCRIPT}
<p>Mit <code>--json</code> kommt genau eine Zeile JSON auf die Standardausgabe. Fehler gehen auf die Fehlerausgabe, der Rückgabewert ist dann 1.</p>

<h2>Eigene Instanz</h2>
{CLI_OWN}
<p>Oder je Aufruf mit <code>--server</code>. Beim Öffnen und Antworten steht die Instanz schon im Link.</p>
<p>Nutzt deine Instanz ein Zertifikat einer eigenen Zertifizierungsstelle, dann nenn Node deren Datei: <code>export NODE_EXTRA_CA_CERTS=/pfad/zur/ca.pem</code>. Sonst lehnt das Werkzeug die Verbindung ab. Die Prüfung abschalten solltest du nicht.</p>

<h2>Was auf dem Rechner liegt</h2>
<p>Die Datei <code>~/.config/ghostdrop/state.json</code> (unter Windows in <code>%APPDATA%</code>) enthält die privaten Schlüssel deiner offenen Anfragen und die Token für die Lesebestätigung. Sie ist nur für dich lesbar (Modus 600). Geheimnisse und Links stehen nicht darin. Mit <code>GHOSTDROP_STATE</code> legst du sie woanders hin.</p>
''',
f'''
<h1>Command line</h1>
<p class="lead">The same as in the browser, from the terminal and from scripts. A link made on the command line opens in the browser and the other way round.</p>

<h2>Install</h2>
<p>You need Node.js 20 or newer. The tool downloads no further packages.</p>
{CLI_INSTALL}
<p>It also works without <code>npm link</code>: <code>node cli/ghostdrop.mjs --help</code>.</p>

<h2>Send</h2>
<p>The secret comes from standard input, from a file or from a hidden prompt. The tool does not take it as an argument, because it would end up in the shell history and the process list.</p>
{CLI_SEND}
{CLI_SEND_OUT}
<table>
  <thead><tr><th>Option</th><th>Meaning</th></tr></thead>
  <tbody>
    <tr><th><code>--ttl 1h|1d|7d</code></th><td>Validity, 1 day by default. Seconds work too.</td></tr>
    <tr><th><code>--no-password</code></th><td>No password, the link alone is enough.</td></tr>
    <tr><th><code>--ask-password</code></th><td>Type your own password into a hidden prompt.</td></tr>
    <tr><th><code>--file &lt;path&gt;</code></th><td>Read the secret from a file.</td></tr>
    <tr><th><code>--notify</code></th><td>Post the link to a webhook, see <a href="{{HERE}}chat/">Slack, Teams and others</a>.</td></tr>
    <tr><th><code>--json</code></th><td>Output for scripts.</td></tr>
  </tbody>
</table>

<h2>Open</h2>
{CLI_OPEN}
<p>Put the link in single quotes, otherwise the shell interprets the <code>#</code>. If the link needs a password, the tool asks for it or takes it from <code>GHOSTDROP_PASSWORD</code>. By then the server has deleted the secret: after a typo the tool asks again instead of giving up.</p>

<h2>Request, answer, collect</h2>
{CLI_REQUEST}
<p><code>request</code> prints the request link and the check code. <code>collect</code> fetches all open answers, or just one when you name its id. <code>forget &lt;id&gt;</code> withdraws a request.</p>

<h2>Read receipt</h2>
<p><code>ghostdrop status</code> shows for everything you sent from this machine whether it is still waiting, when it was opened or whether it expired.</p>
<p><code>ghostdrop revoke &lt;id&gt;</code> deletes a secret from the server as long as nobody has opened it. The id is in the output of <code>status</code>. If the link has been opened, the command reports the time and exits with code 1.</p>

<h2>In scripts</h2>
{CLI_SCRIPT}
<p>With <code>--json</code> exactly one line of JSON goes to standard output. Errors go to standard error and the exit code is 1.</p>

<h2>Your own instance</h2>
{CLI_OWN}
<p>Or per call with <code>--server</code>. When opening and answering, the instance is already part of the link.</p>
<p>If your instance uses a certificate from a certificate authority of your own, tell Node where its file is: <code>export NODE_EXTRA_CA_CERTS=/path/to/ca.pem</code>. Otherwise the tool refuses the connection. Do not switch the check off.</p>

<h2>What stays on the machine</h2>
<p>The file <code>~/.config/ghostdrop/state.json</code> (on Windows in <code>%APPDATA%</code>) holds the private keys of your open requests and the tokens for read receipts. Only you can read it (mode 600). It contains neither secrets nor links. <code>GHOSTDROP_STATE</code> moves it elsewhere.</p>
''')

# ---------------------------------------------------------------------- chat
CHAT_HOOK = code('''
export GHOSTDROP_WEBHOOK=https://hooks.slack.com/services/T…/B…/…
echo -n "$NEW_PASSWORD" | ghostdrop send --notify
''')
doc('chat', 'Slack, Teams und Co.', 'Slack, Teams and others',
 'Using ghostdrop links in Slack, Microsoft Teams and other chats, and posting them through a webhook.',
f'''
<h1>Slack, Teams und Co.</h1>
<p class="lead">ghostdrop-Links funktionieren in jedem Chat. Zwei Dinge solltest du wissen, bevor du einen hineinkopierst.</p>

<h2>Was mit einem Link im Chat passiert</h2>
<ul>
  <li><strong>Vorschauen verbrauchen ihn nicht.</strong> Slack und Teams rufen Links ab, um eine Vorschau zu bauen. Das Geheimnis holt erst der Klick auf „Geheimnis anzeigen“.</li>
  <li><strong>Der Chat speichert den Link.</strong> Bei einem Einmal-Link gehört dazu der Schlüssel hinter dem <code>#</code>. Er steht dann im Verlauf, in Exporten und in der Suche. Nach dem ersten Öffnen ist er wertlos, davor nicht.</li>
</ul>
<p>Daraus folgt:</p>
<ul>
  <li>Sende mit Passwort und gib das Passwort nicht im selben Chat weiter.</li>
  <li>Oder dreh die Richtung um: Poste einen <a href="{{HERE}}request/">Anfrage-Link</a>. Er enthält keinen Schlüssel und darf in jedem Kanal stehen.</li>
</ul>

<h2>Teilen von der Seite aus</h2>
<p>Auf Geräten mit Teilen-Menü steht unter jedem erzeugten Link der Knopf „Teilen …“. Er reicht den Link an Mail, Teams, Slack, Signal und andere Apps weiter. Übergeben werden nur der Link und ein kurzer Begleitsatz, nie das Passwort. Browser ohne Teilen-Menü zeigen den Knopf nicht, dort kopierst du den Link.</p>

<h2>Link automatisch posten</h2>
<p>Die <a href="{{HERE}}cli/">Kommandozeile</a> kann den Link nach dem Erzeugen an einen eingehenden Webhook schicken. Das passt zu Slack und Mattermost, die beide eine Nachricht der Form <code>{{"text": "…"}}</code> annehmen.</p>
{CHAT_HOOK}
<p>Gepostet wird nur der Link mit seiner Gültigkeit. Das Passwort und das Geheimnis gehen nie an den Webhook. Gib das Passwort auf einem anderen Weg weiter oder nutze <code>ghostdrop request --notify</code>.</p>
<p>Microsoft Teams erwartet für Webhooks ein eigenes Kartenformat, das die Kommandozeile noch nicht erzeugt. Kopier den Link dort von Hand in den Chat.</p>

<h2>Warum es keinen Bot gibt, dem du das Geheimnis schreibst</h2>
<p>Ein Slash-Befehl wie <code>/ghostdrop mein-passwort</code> wäre bequem. Das Geheimnis liefe dabei aber im Klartext durch den Chat-Anbieter und durch den Server des Bots, bevor irgendetwas verschlüsselt. Genau das verhindert ghostdrop sonst. Verschlüsselt wird deshalb immer auf deinem Gerät: im Browser oder in der Kommandozeile.</p>
''',
f'''
<h1>Slack, Teams and others</h1>
<p class="lead">ghostdrop links work in every chat. There are two things to know before you paste one.</p>

<h2>What happens to a link in a chat</h2>
<ul>
  <li><strong>Previews do not use it up.</strong> Slack and Teams fetch links to build a preview. Only the click on “Show secret” fetches the secret.</li>
  <li><strong>The chat stores the link.</strong> For a one-time link that includes the key behind the <code>#</code>. It then sits in the history, in exports and in search. After the first opening it is worthless, before that it is not.</li>
</ul>
<p>What follows:</p>
<ul>
  <li>Send with a password and do not pass the password on in the same chat.</li>
  <li>Or turn the direction around: post a <a href="{{HERE}}request/">request link</a>. It holds no key and may sit in any channel.</li>
</ul>

<h2>Sharing from the page</h2>
<p>On devices with a share sheet every link you create comes with a “Share …” button. It passes the link on to mail, Teams, Slack, Signal and other apps. Only the link and a short note are handed over, never the password. Browsers without a share sheet do not show the button; copy the link there.</p>

<h2>Posting the link automatically</h2>
<p>The <a href="{{HERE}}cli/">command line</a> can send the link to an incoming webhook once it is created. That fits Slack and Mattermost, which both accept a message of the form <code>{{"text": "…"}}</code>.</p>
{CHAT_HOOK}
<p>Only the link and its validity are posted. The password and the secret never go to the webhook. Pass the password on by another route or use <code>ghostdrop request --notify</code>.</p>
<p>Microsoft Teams expects its own card format for webhooks, which the command line does not produce yet. Paste the link into the chat by hand there.</p>

<h2>Why there is no bot you tell the secret to</h2>
<p>A slash command like <code>/ghostdrop my-password</code> would be convenient. But the secret would pass through the chat provider and the bot's server in plain text before anything is encrypted. That is what ghostdrop prevents everywhere else. Encryption therefore always happens on your device: in the browser or on the command line.</p>
''')

# ----------------------------------------------------------------------- api
API_CURL = code('''
curl 'https://ghostdrop.de/api/?a=info'
{"version":1,"ttl_options":[3600,86400,604800],"max_secret_blob":14000,"max_answer_blob":15600}
''')
API_POW = code('''
GET  api/?a=challenge            → {"challenge": "…", "bits": 16}
find a nonce so that SHA-256(challenge + ":" + nonce) starts with 16 zero bits
POST api/?a=secret.create        ← {"blob": "…", "ttl": 86400, "pow": {"challenge": "…", "nonce": "…"}}
''')
API_TABLE = '''
<table>
  <thead><tr><th>{a}</th><th>{m}</th><th>{w}</th></tr></thead>
  <tbody>
    <tr><th><code>info</code></th><td>GET</td><td>{info}</td></tr>
    <tr><th><code>challenge</code></th><td>GET</td><td>{challenge}</td></tr>
    <tr><th><code>secret.create</code></th><td>POST*</td><td>{sc}</td></tr>
    <tr><th><code>secret.status</code></th><td>GET</td><td>{ss}</td></tr>
    <tr><th><code>secret.take</code></th><td>POST</td><td>{st}</td></tr>
    <tr><th><code>secret.receipt</code></th><td>POST</td><td>{sr}</td></tr>
    <tr><th><code>secret.revoke</code></th><td>POST</td><td>{sv}</td></tr>
    <tr><th><code>request.create</code></th><td>POST*</td><td>{rc}</td></tr>
    <tr><th><code>request.get</code></th><td>GET</td><td>{rg}</td></tr>
    <tr><th><code>request.answer</code></th><td>POST*</td><td>{ra}</td></tr>
    <tr><th><code>request.collect</code></th><td>POST</td><td>{rl}</td></tr>
    <tr><th><code>request.cancel</code></th><td>POST</td><td>{rx}</td></tr>
  </tbody>
</table>
'''
doc('api', 'API', 'API',
 'The ghostdrop HTTP API: actions, proof of work and where the full reference is.',
f'''
<h1>API</h1>
<p class="lead">Die Seite und die Kommandozeile sprechen mit dem Server über elf Aktionen an einer Adresse. Der Server nimmt nur fertig verschlüsselte Blobs an: Verschlüsseln muss dein Client selbst.</p>
{API_CURL}

<h2>Aktionen</h2>
{API_TABLE.format(a='Aktion', m='Methode', w='Zweck', info='Einstellungen der Instanz', challenge='Aufgabe für den Proof of Work', sc='verschlüsseltes Geheimnis ablegen', ss='prüfen, ob ein Geheimnis existiert, ohne es abzurufen', st='Geheimnis abrufen und löschen', sr='Lesebestätigung abfragen', sv='ungelesenes Geheimnis zurückrufen', rc='Anfrage mit öffentlichem Schlüssel anlegen', rg='öffentlichen Schlüssel einer Anfrage holen', ra='verschlüsselte Antwort ablegen', rl='Antwort abholen und löschen', rx='Anfrage zurückziehen')}
<p>* braucht einen Proof of Work.</p>
<p>Alle Aufrufe gehen an <code>api/?a=&lt;Aktion&gt;</code>. Antworten sind JSON, Fehler kommen als HTTP-Status mit <code>{{"error": "&lt;Code&gt;"}}</code>. Es gibt kein Konto und keinen API-Key.</p>

<h2>Proof of Work</h2>
<p>Schreibende Aufrufe kosten etwas Rechenzeit, damit niemand den Speicher im Vorbeigehen füllt. Eine Aufgabe gilt 300 Sekunden und genau einmal.</p>
{API_POW}

<h2>Limits</h2>
<p>Im Standard 30 schreibende und 300 lesende Aufrufe pro Anschluss und Stunde. Darüber antwortet der Server mit 429 und <code>Retry-After</code>.</p>

<h2>Vollständige Referenz</h2>
<p>Felder, Fehlercodes, Link- und Blob-Formate stehen in <a href="{{GH}}/blob/main/docs/API.md" rel="noopener">docs/API.md</a>. Wer einen eigenen Client baut, übernimmt am besten <a href="{{GH}}/blob/main/public/js/crypto.js" rel="noopener">crypto.js</a>: Die Datei läuft unverändert im Browser und in Node.js. Beide Backends (PHP und Cloudflare Worker) halten sich an dieselbe Referenz und laufen gegen dieselben Tests.</p>
''',
f'''
<h1>API</h1>
<p class="lead">The page and the command line talk to the server through eleven actions at one address. The server accepts finished encrypted blobs only: your client has to do the encryption.</p>
{API_CURL}

<h2>Actions</h2>
{API_TABLE.format(a='Action', m='Method', w='Purpose', info='settings of the instance', challenge='task for the proof of work', sc='store an encrypted secret', ss='check whether a secret exists without fetching it', st='fetch a secret and delete it', sr='ask for the read receipt', sv='revoke an unread secret', rc='create a request with a public key', rg='get the public key of a request', ra='store an encrypted answer', rl='collect an answer and delete it', rx='withdraw a request')}
<p>* needs a proof of work.</p>
<p>All calls go to <code>api/?a=&lt;action&gt;</code>. Answers are JSON, errors come as an HTTP status with <code>{{"error": "&lt;code&gt;"}}</code>. There is no account and no API key.</p>

<h2>Proof of work</h2>
<p>Write calls cost a little computing time so that nobody fills the storage in passing. A challenge is valid for 300 seconds and exactly once.</p>
{API_POW}

<h2>Limits</h2>
<p>By default 30 write and 300 read calls per connection and hour. Beyond that the server answers with 429 and <code>Retry-After</code>.</p>

<h2>Full reference</h2>
<p>Fields, error codes, link and blob formats are in <a href="{{GH}}/blob/main/docs/API.md" rel="noopener">docs/API.md</a>. If you build your own client, take <a href="{{GH}}/blob/main/public/js/crypto.js" rel="noopener">crypto.js</a>: the file runs unchanged in the browser and in Node.js. Both backends (PHP and Cloudflare Worker) follow the same reference and run against the same tests.</p>
''')

# -------------------------------------------------------------- self-hosting
NGINX_API = code('location ~ ^/api/(?!(index\\.php)?$) { return 404; }')
CRON = code('*/15 * * * * php /path/to/api/cleanup.php')
doc('self-hosting', 'Überblick und PHP', 'Overview and PHP',
 'Run your own ghostdrop instance: the options, and the installation on web space with PHP.',
f'''
<h1>Selbst betreiben</h1>
<p class="lead">Eine eigene Instanz ist in wenigen Minuten aufgesetzt. Es gibt drei Wege mit derselben Seite und derselben Schnittstelle.</p>
<table>
  <thead><tr><th>Weg</th><th>Braucht</th><th>Speichert in</th></tr></thead>
  <tbody>
    <tr><th>PHP (diese Seite)</th><td>Webspace mit PHP 8.1 oder neuer</td><td>Dateien</td></tr>
    <tr><th><a href="{{HERE}}cloudflare/">Cloudflare</a></th><td>Cloudflare-Konto, der kostenlose Tarif reicht</td><td>D1-Datenbank</td></tr>
    <tr><th><a href="{{HERE}}docker/">Docker</a></th><td>Server mit Docker</td><td>Dateien in einem Volume</td></tr>
  </tbody>
</table>
<p>In jedem Fall brauchst du HTTPS. Die Verschlüsselung im Browser (WebCrypto) arbeitet nur auf HTTPS-Seiten und auf <code>localhost</code>. Wer das Zertifikat besorgt, steht unter <a href="{{HERE}}tls/">HTTPS und Zertifikate</a>.</p>
<p>Eine Installation enthält nur das Tool: die Seite zum Senden, Anfordern und Abholen. Diese Dokumentation und die FAQ gehören zu ghostdrop.de und werden nicht mit ausgeliefert. Im Kopf des Tools steht dafür ein Link auf ghostdrop.de.</p>

<h2>Installation mit PHP</h2>
<ol>
  <li>Kopier den Inhalt von <code>public/</code> in den Ordner, der ghostdrop ausliefern soll.</li>
  <li>Kopier den Ordner <code>api/</code> in denselben Ordner, sodass die API unter <code>…/api/</code> antwortet.</li>
  <li>Kopier <code>api/config.sample.php</code> nach <code>api/config.php</code> und setz <code>data_dir</code> auf einen Ordner außerhalb des Web-Verzeichnisses, in den PHP schreiben darf.</li>
  <li>Öffne die Seite und schick dir selbst ein Geheimnis.</li>
</ol>
<p>Eine Datenbank brauchst du nicht. Alle Einstellungen stehen unter <a href="{{HERE}}configuration/">Konfiguration</a>.</p>

<h2>Seite und API auf verschiedenen Hosts</h2>
<ol>
  <li>Leg <code>public/</code> auf den statischen Host und <code>api/</code> auf den PHP-Host.</li>
  <li>Trag in <code>public/config.js</code> bei <code>api</code> die volle Adresse der API ein.</li>
  <li>Ergänze in den HTML-Dateien und in <code>public/_headers</code> den Origin der API bei <code>connect-src</code> in der Content-Security-Policy.</li>
  <li>Trag in <code>api/config.php</code> den Origin der Seite bei <code>allowed_origins</code> ein.</li>
</ol>

<h2>Header und Schutz des API-Ordners</h2>
<p>Die HTML-Dateien bringen die Content-Security-Policy als Meta-Tag mit. Hosts, die <code>public/_headers</code> lesen, senden sie zusätzlich als Header. Auf Apache oder nginx setzt du die Header aus dieser Datei selbst.</p>
<p><code>api/.htaccess</code> lässt Apache nur <code>index.php</code> ausliefern. Auf nginx sperrst du den Rest des Ordners so:</p>
{NGINX_API}

<h2>Aufräumen</h2>
<p>Die API entfernt abgelaufene Einträge von Zeit zu Zeit selbst. Soll das pünktlich geschehen, ruf das Aufräum-Skript per Cron auf:</p>
{CRON}

<h2>Nach dem Aufsetzen</h2>
<ul>
  <li>Schalte das Zugriffsprotokoll des Webservers für diese Seite ab, wenn du kannst. Der Schlüssel steht nie darin, aber wer wann eine Kennung abgerufen hat, schon.</li>
  <li>Halte fremde Skripte von der Seite fern: keine Statistik, kein Chat-Widget, kein Captcha.</li>
  <li>Trag in <code>public/config.js</code> Links zu Impressum und Datenschutz ein, wenn du die Instanz öffentlich anbietest.</li>
</ul>
''',
f'''
<h1>Run it yourself</h1>
<p class="lead">Your own instance is up in a few minutes. There are three routes with the same page and the same interface.</p>
<table>
  <thead><tr><th>Route</th><th>Needs</th><th>Stores in</th></tr></thead>
  <tbody>
    <tr><th>PHP (this page)</th><td>web space with PHP 8.1 or newer</td><td>files</td></tr>
    <tr><th><a href="{{HERE}}cloudflare/">Cloudflare</a></th><td>a Cloudflare account, the free plan is enough</td><td>a D1 database</td></tr>
    <tr><th><a href="{{HERE}}docker/">Docker</a></th><td>a server with Docker</td><td>files in a volume</td></tr>
  </tbody>
</table>
<p>In every case you need HTTPS. Encryption in the browser (WebCrypto) works only on HTTPS pages and on <code>localhost</code>. Who provides the certificate is covered under <a href="{{HERE}}tls/">HTTPS and certificates</a>.</p>
<p>An installation holds only the tool: the page for sending, requesting and collecting. This documentation and the FAQ belong to ghostdrop.de and are not shipped with it. The header of the tool links to ghostdrop.de instead.</p>

<h2>Install with PHP</h2>
<ol>
  <li>Copy the contents of <code>public/</code> into the folder that should serve ghostdrop.</li>
  <li>Copy the folder <code>api/</code> into the same folder so that the API answers under <code>…/api/</code>.</li>
  <li>Copy <code>api/config.sample.php</code> to <code>api/config.php</code> and set <code>data_dir</code> to a folder outside the web root that PHP may write to.</li>
  <li>Open the page and send yourself a secret.</li>
</ol>
<p>You need no database. All settings are under <a href="{{HERE}}configuration/">Configuration</a>.</p>

<h2>Page and API on different hosts</h2>
<ol>
  <li>Put <code>public/</code> on the static host and <code>api/</code> on the PHP host.</li>
  <li>Enter the full address of the API under <code>api</code> in <code>public/config.js</code>.</li>
  <li>Add the origin of the API to <code>connect-src</code> in the Content Security Policy of the HTML files and of <code>public/_headers</code>.</li>
  <li>Enter the origin of the page under <code>allowed_origins</code> in <code>api/config.php</code>.</li>
</ol>

<h2>Headers and protecting the API folder</h2>
<p>The HTML files carry the Content Security Policy as a meta tag. Hosts that read <code>public/_headers</code> also send it as a header. On Apache or nginx you set the headers from that file yourself.</p>
<p><code>api/.htaccess</code> lets Apache serve only <code>index.php</code>. On nginx you block the rest of the folder like this:</p>
{NGINX_API}

<h2>Cleaning up</h2>
<p>The API removes expired entries on its own from time to time. If that should happen on schedule, call the cleanup script from cron:</p>
{CRON}

<h2>After the setup</h2>
<ul>
  <li>Switch off the web server's access log for this site if you can. The key is never in it, but who fetched which id and when is.</li>
  <li>Keep third-party scripts off the page: no analytics, no chat widget, no captcha.</li>
  <li>Enter links to a legal notice and a privacy page in <code>public/config.js</code> if you offer the instance to the public.</li>
</ul>
''')

# ---------------------------------------------------------------- cloudflare
CF_STEPS = code('''
npm ci
npx wrangler login
npx wrangler d1 create ghostdrop
cp worker/wrangler.example.jsonc worker/wrangler.jsonc
# put the database_id from the "d1 create" output into worker/wrangler.jsonc
npx wrangler d1 migrations apply ghostdrop --remote -c worker/wrangler.jsonc
npx wrangler deploy -c worker/wrangler.jsonc
''')
CF_ROUTE = code('''
"routes": [{ "pattern": "secrets.example.org", "custom_domain": true }],
"workers_dev": false
''')
doc('cloudflare', 'Cloudflare', 'Cloudflare',
 'Run ghostdrop on Cloudflare Workers with a D1 database.',
f'''
<h1>Cloudflare</h1>
<p class="lead">Ein Worker liefert die Seite aus <code>public/</code> und beantwortet <code>/api/</code> selbst. Gespeichert wird in einer D1-Datenbank. Einen eigenen Server brauchst du nicht.</p>

<h2>Aufsetzen</h2>
{CF_STEPS}
<p>Danach läuft die Instanz unter der workers.dev-Adresse, die Wrangler ausgibt.</p>

<h2>Eigene Domain</h2>
<p>Die Domain muss als Zone in deinem Cloudflare-Konto liegen. Trag sie in <code>worker/wrangler.jsonc</code> ein und stell erneut bereit. Den DNS-Eintrag und das Zertifikat legt Cloudflare an.</p>
{CF_ROUTE}

<h2>Einstellungen der Zone</h2>
<p>Cloudflare kann eigene Skripte in Seiten einfügen. Auf einer Seite, die Geheimnisse verarbeitet, soll kein fremder Code laufen. Lass für die Domain deshalb ausgeschaltet:</p>
<ul>
  <li>Rocket Loader</li>
  <li>E-Mail-Adressverschleierung</li>
  <li>die automatische Einbindung von Web Analytics</li>
  <li>„Bot Fight“-Modus und andere Prüfungen, die JavaScript oder Zwischenseiten einschieben</li>
</ul>
<p>Sinnvoll sind dagegen „Immer HTTPS verwenden“, TLS 1.2 als Mindestversion und eine Regel zur Durchsatzbegrenzung auf <code>/api</code> als grober Flutschutz vor dem Worker.</p>

<h2>Automatisch bereitstellen</h2>
<p>Unter „Workers und Pages“ kannst du das Repository verbinden. Als Bereitstellungsbefehl trägst du <code>npx wrangler deploy -c worker/wrangler.jsonc</code> ein, einen Build-Befehl braucht es nicht. Jeder Push auf den gewählten Branch geht dann live.</p>
<p>Bringt ein Update eine neue Datei unter <code>worker/migrations/</code> mit, dann führ <code>npx wrangler d1 migrations apply ghostdrop --remote -c worker/wrangler.jsonc</code> vor dem Deploy noch einmal aus. Der Deploy-Befehl ändert die Datenbank nicht.</p>

<h2>Gut zu wissen</h2>
<ul>
  <li>Die Einstellungen stehen unter <code>vars</code> in <code>worker/wrangler.jsonc</code>, siehe <a href="{{HERE}}configuration/">Konfiguration</a>.</li>
  <li>Abgelaufene Einträge entfernt ein Cron-Trigger alle 15 Minuten.</li>
  <li>Beim Anlegen der Datenbank kannst du ein Hoheitsgebiet wählen, zum Beispiel die Europäische Union.</li>
  <li>Protokolle des Workers sind im Beispiel nicht eingeschaltet. Lass es dabei.</li>
</ul>
''',
f'''
<h1>Cloudflare</h1>
<p class="lead">A Worker serves the page from <code>public/</code> and answers <code>/api/</code> itself. Storage is a D1 database. You need no server of your own.</p>

<h2>Setup</h2>
{CF_STEPS}
<p>After that the instance runs under the workers.dev address Wrangler prints.</p>

<h2>Your own domain</h2>
<p>The domain has to be a zone in your Cloudflare account. Enter it in <code>worker/wrangler.jsonc</code> and deploy again. Cloudflare creates the DNS record and the certificate.</p>
{CF_ROUTE}

<h2>Zone settings</h2>
<p>Cloudflare can insert scripts of its own into pages. No foreign code should run on a page that handles secrets. So keep these switched off for the domain:</p>
<ul>
  <li>Rocket Loader</li>
  <li>Email Address Obfuscation</li>
  <li>the automatic Web Analytics snippet</li>
  <li>Bot Fight Mode and other checks that insert JavaScript or interstitial pages</li>
</ul>
<p>Worth having, on the other hand: “Always Use HTTPS”, TLS 1.2 as the minimum version and a rate limiting rule on <code>/api</code> as a coarse flood guard in front of the Worker.</p>

<h2>Deploying automatically</h2>
<p>Under “Workers &amp; Pages” you can connect the repository. Enter <code>npx wrangler deploy -c worker/wrangler.jsonc</code> as the deploy command; no build command is needed. Every push to the chosen branch then goes live.</p>
<p>If an update brings a new file under <code>worker/migrations/</code>, run <code>npx wrangler d1 migrations apply ghostdrop --remote -c worker/wrangler.jsonc</code> again before you deploy. The deploy command does not change the database.</p>

<h2>Good to know</h2>
<ul>
  <li>The settings are under <code>vars</code> in <code>worker/wrangler.jsonc</code>, see <a href="{{HERE}}configuration/">Configuration</a>.</li>
  <li>A cron trigger removes expired entries every 15 minutes.</li>
  <li>When you create the database you can pick a jurisdiction, for example the European Union.</li>
  <li>The example does not switch on Worker logs. Keep it that way.</li>
</ul>
''')

# -------------------------------------------------------------------- docker
exec((HERE / 'docker_page.py').read_text(encoding='utf-8'))

# ------------------------------------------------------------- configuration
CONF_ROWS = [
    ('Gültigkeiten', 'Validities', 'ttl_options', 'TTL_OPTIONS', 'GHOSTDROP_TTL_OPTIONS', '3600, 86400, 604800', 'Zur Auswahl stehende Gültigkeiten in Sekunden.', 'The validities on offer, in seconds.'),
    ('Proof of Work', 'Proof of work', 'pow_bits', 'POW_BITS', 'GHOSTDROP_POW_BITS', '16', 'Rechenaufgabe für schreibende Aufrufe in führenden Nullbits. 0 schaltet sie ab.', 'Computing task for write calls in leading zero bits. 0 turns it off.'),
    ('Limit für schreibende Aufrufe', 'Limit for write calls', 'rate_limits.write', 'RATE_WRITE', 'GHOSTDROP_RATE_WRITE', '30', 'Schreibende Aufrufe pro Anschluss und Stunde. 0 schaltet das Limit ab.', 'Write calls per connection and hour. 0 turns the limit off.'),
    ('Limit für lesende Aufrufe', 'Limit for read calls', 'rate_limits.read', 'RATE_READ', 'GHOSTDROP_RATE_READ', '300', 'Lesende Aufrufe pro Anschluss und Stunde. 0 schaltet das Limit ab.', 'Read calls per connection and hour. 0 turns the limit off.'),
    ('Lesebestätigung aufbewahren', 'Keeping read receipts', 'receipt_days', 'RECEIPT_DAYS', 'GHOSTDROP_RECEIPT_DAYS', '7', 'So viele Tage nach Ablauf eines Geheimnisses bleibt die Lesebestätigung abrufbar.', 'Days after a secret expires for which its read receipt stays available.'),
    ('Größe eines Geheimnisses', 'Size of a secret', 'max_secret_blob', 'MAX_SECRET_BLOB', '', '14000', 'Obergrenze in base64url-Zeichen. Der Standard reicht für 10.000 Bytes Text.', 'Upper limit in base64url characters. The default fits 10,000 bytes of text.'),
    ('Größe einer Antwort', 'Size of an answer', 'max_answer_blob', 'MAX_ANSWER_BLOB', '', '15600', 'Obergrenze für die Antwort auf eine Anfrage, ebenfalls in base64url-Zeichen.', 'Upper limit for the answer to a request, also in base64url characters.'),
    ('Erlaubte Origins', 'Allowed origins', 'allowed_origins', 'ALLOWED_ORIGINS', 'GHOSTDROP_ALLOWED_ORIGINS', '', 'Origins, die die API aus dem Browser aufrufen dürfen. Nur nötig, wenn Seite und API auf verschiedenen Hosts liegen.', 'Origins that may call the API from a browser. Only needed when page and API are on different hosts.'),
    ('Datenordner', 'Data folder', 'data_dir', '', '', 'api/data', 'Ordner für die verschlüsselten Einträge, am besten außerhalb des Web-Verzeichnisses. Cloudflare speichert in D1, das Docker-Image fest unter /var/lib/ghostdrop.', 'Folder for the encrypted entries, ideally outside the web root. Cloudflare stores in D1, the Docker image always under /var/lib/ghostdrop.'),
    ('Client-Adresse hinter einem Proxy', 'Client address behind a proxy', 'ip_header', '', 'GHOSTDROP_IP_HEADER', 'null', 'Kopfzeile mit der Adresse des Clients, zum Beispiel HTTP_CF_CONNECTING_IP. Nur setzen, wenn der Proxy der einzige Weg zur API ist, sonst kann jeder die Adresse fälschen. Cloudflare ermittelt die Adresse selbst. Das Docker-Image liest im Standard X-Forwarded-For und schreibt den Namen so, wie der Proxy ihn sendet.', 'Header that carries the client address, for example HTTP_CF_CONNECTING_IP. Set it only if the proxy is the only way to reach the API, otherwise anyone can fake the address. Cloudflare finds the address itself. The Docker image reads X-Forwarded-For by default and takes the name the way the proxy sends it.'),
    ('Vertrauenswürdige Proxys', 'Trusted proxies', '', '', 'GHOSTDROP_TRUSTED_PROXIES', 'RFC 1918, fc00::/7, loopback', 'Nur das Docker-Image: Adressen oder Netze, von denen es die Kopfzeile mit der Client-Adresse annimmt. Im Standard alle privaten Netze. Grenze es auf die Adresse deines Proxys ein.', 'Docker image only: addresses or networks from which it accepts the header with the client address. By default all private networks. Narrow it to the address of your proxy.'),
]
def conf_table(lang):
    de = lang == 'de'
    out = []
    for tde, ten, php, cf, dk, default, dde, den in CONF_ROWS:
        names = ''.join(
            f'<div><dt>{label}</dt><dd>{"<code>" + value + "</code>" if value else ("entfällt" if de else "not used")}</dd></div>'
            for label, value in (('PHP', php), ('Cloudflare', cf), ('Docker', dk)))
        shown = f'<code>{default}</code>' if default else ('leer' if de else 'empty')
        out.append(f'''<section class="setting">
  <h3>{tde if de else ten}</h3>
  <p>{dde if de else den}</p>
  <dl class="setting-names">{names}<div><dt>{"Standard" if de else "Default"}</dt><dd>{shown}</dd></div></dl>
</section>''')
    return '<div class="settings">\n' + '\n'.join(out) + '\n</div>'
CONF_JS = code('''
window.GHOSTDROP = {
  api: 'api/',
  imprint: '/impressum/',
  privacy: '/datenschutz/',
};
''')
doc('configuration', 'Konfiguration', 'Configuration',
 'All ghostdrop settings for the PHP backend, the Cloudflare Worker and the Docker image.',
f'''
<h1>Konfiguration</h1>
<p class="lead">Alle drei Wege kennen dieselben Einstellungen, nur der Ort unterscheidet sich.</p>
<ul>
  <li><strong>PHP:</strong> <code>api/config.php</code>, Vorlage ist <code>api/config.sample.php</code>.</li>
  <li><strong>Cloudflare:</strong> <code>vars</code> in <code>worker/wrangler.jsonc</code>, alle Werte als Text.</li>
  <li><strong>Docker:</strong> Umgebungsvariablen in <code>docker/.env</code>.</li>
</ul>

<h2>Server</h2>
{conf_table('de')}
<p>Listen wie die Gültigkeiten schreibst du bei Cloudflare und Docker mit Kommas: <code>3600,86400,604800</code>.</p>

<h2>Seite</h2>
<p><code>public/config.js</code> wird vor der Anwendung geladen:</p>
{CONF_JS}
<ul>
  <li><code>api</code>: Adresse der API, relativ zur Seite oder vollständig.</li>
  <li><code>imprint</code>, <code>privacy</code>: Links für die Fußzeile. Lässt du sie weg, erscheinen keine.</li>
</ul>

<h2>Empfehlungen</h2>
<ul>
  <li>Lass den Proof of Work an. 16 Bit kosten einen Browser den Bruchteil einer Sekunde.</li>
  <li>Längere Gültigkeiten als 7 Tage machen aus einem Übergabe-Werkzeug einen Speicher. Dafür ist ghostdrop nicht gedacht.</li>
  <li>Hebst du die Größengrenze an, dann heb auch <code>MAX_TEXT_BYTES</code> in <code>public/js/crypto.js</code> an. Sonst lehnt schon die Seite längeren Text ab.</li>
</ul>
''',
f'''
<h1>Configuration</h1>
<p class="lead">All three routes know the same settings; only the place differs.</p>
<ul>
  <li><strong>PHP:</strong> <code>api/config.php</code>, the template is <code>api/config.sample.php</code>.</li>
  <li><strong>Cloudflare:</strong> <code>vars</code> in <code>worker/wrangler.jsonc</code>, all values as text.</li>
  <li><strong>Docker:</strong> environment variables in <code>docker/.env</code>.</li>
</ul>

<h2>Server</h2>
{conf_table('en')}
<p>On Cloudflare and Docker write lists such as the validities with commas: <code>3600,86400,604800</code>.</p>

<h2>Page</h2>
<p><code>public/config.js</code> loads before the application:</p>
{CONF_JS}
<ul>
  <li><code>api</code>: address of the API, relative to the page or absolute.</li>
  <li><code>imprint</code>, <code>privacy</code>: links for the footer. Leave them out and none appear.</li>
</ul>

<h2>Recommendations</h2>
<ul>
  <li>Keep the proof of work on. 16 bits cost a browser a fraction of a second.</li>
  <li>Validities longer than 7 days turn a handover tool into storage. ghostdrop is not meant for that.</li>
  <li>If you raise the size limit, also raise <code>MAX_TEXT_BYTES</code> in <code>public/js/crypto.js</code>. Otherwise the page already rejects longer text.</li>
</ul>
''')

# -------------------------------------------------------------------- crypto
CR_LINKS = code('''
https://host/#s/<id>/<key>            send:    key = 32 random bytes, base64url
https://host/#r/<id>/<fingerprint>    request: first 16 bytes of SHA-256(public key)
''')
CR_BLOB = code('''
secret:  version(1) | flags(1) | [salt(16)] | iv(12) | ciphertext + tag
answer:  version(1) | flags(1) | kem-ciphertext(1120) | iv(12) | ciphertext + tag
''')
CR_TABLE = '''
<table>
  <thead><tr><th>{p}</th><th>{w}</th></tr></thead>
  <tbody>
    <tr><th>{enc}</th><td>AES-256-GCM (WebCrypto)</td></tr>
    <tr><th>{kdf}</th><td>HKDF-SHA-256</td></tr>
    <tr><th>{pw}</th><td>PBKDF2-HMAC-SHA-256, 600.000 {it}</td></tr>
    <tr><th>{kem}</th><td>X-Wing: ML-KEM-768 + X25519 (<code>@noble/post-quantum</code>)</td></tr>
    <tr><th>{pad}</th><td>{padv}</td></tr>
    <tr><th>{rnd}</th><td><code>crypto.getRandomValues</code></td></tr>
  </tbody>
</table>
'''
doc('crypto', 'Kryptografie', 'Cryptography',
 'How ghostdrop encrypts: algorithms, key derivation, link and blob formats.',
f'''
<h1>Kryptografie</h1>
<p class="lead">Die gesamte Kryptografie liegt in einer Datei von knapp 300 Zeilen: <a href="{{GH}}/blob/main/public/js/crypto.js" rel="noopener">crypto.js</a>. Sie läuft unverändert im Browser und in der Kommandozeile.</p>

<h2>Bausteine</h2>
{CR_TABLE.format(p='Zweck', w='Verfahren', enc='Verschlüsselung', kdf='Schlüsselableitung', pw='Passwort', it='Runden', kem='Schlüsselaustausch beim Anfordern', pad='Auffüllen', padv='4 Bytes Länge, Text, Nullen bis zum nächsten Vielfachen von 256 Bytes', rnd='Zufall')}

<h2>Senden</h2>
<ol>
  <li>Der Browser würfelt einen Link-Schlüssel von 256 Bit.</li>
  <li>Mit Passwort: PBKDF2 macht aus Passwort und einem zufälligen Salt 32 Bytes. Sie dienen als Salt für den nächsten Schritt. Ohne Passwort sind es 32 Nullbytes.</li>
  <li>HKDF leitet aus Link-Schlüssel und diesem Salt den AES-Schlüssel ab.</li>
  <li>AES-256-GCM verschlüsselt den aufgefüllten Text. Der Kopf des Blobs ist als zusätzliche Daten mit gesichert.</li>
  <li>Der Blob geht zum Server, der Link-Schlüssel hinter das <code>#</code> im Link.</li>
</ol>
<p>Wer nur den Link hat, scheitert am Passwort. Wer nur das Passwort hat, hat keinen Link-Schlüssel. Der Server hat keines von beiden.</p>

<h2>Anfordern</h2>
<ol>
  <li>Der Browser des Empfängers erzeugt ein X-Wing-Schlüsselpaar und ein Abhol-Token. Zum Server gehen der öffentliche Schlüssel und die Prüfsumme des Tokens.</li>
  <li>Der Link trägt die ersten 128 Bit von SHA-256 über den öffentlichen Schlüssel.</li>
  <li>Der Browser des Absenders holt den öffentlichen Schlüssel, vergleicht ihn mit dem Wert im Link und bricht bei Abweichung ab.</li>
  <li>X-Wing liefert ein gemeinsames Geheimnis und einen Schlüsseltext von 1120 Bytes. HKDF leitet daraus den AES-Schlüssel ab, als Salt dient SHA-256 über den öffentlichen Schlüssel.</li>
  <li>Der Empfänger holt die Antwort mit seinem Token ab und entschlüsselt mit dem privaten Schlüssel.</li>
</ol>
<p>X-Wing kombiniert ein klassisches und ein Post-Quanten-Verfahren. Die Antwort bleibt vertraulich, solange eines von beiden hält.</p>

<h2>Links</h2>
{CR_LINKS}
<p>Der Teil hinter dem <code>#</code> gehört nicht zur Anfrage an den Server. Die Seite sendet außerdem keinen Referrer.</p>

<h2>Blobs</h2>
{CR_BLOB}
<p>Alles ist base64url-kodiert. Die genaue Beschreibung steht in der <a href="{{GH}}/blob/main/docs/API.md" rel="noopener">API-Referenz</a>.</p>

<h2>Warum beim Senden kein Post-Quanten-Verfahren</h2>
<p>Beim Senden gibt es niemanden, mit dem der Browser einen Schlüssel aushandeln könnte: Der Empfänger ist noch nicht da. Der Schlüssel muss im Link reisen, und der Link ist so sicher wie sein Weg. AES-256 selbst hält auch Quantencomputern stand. Soll der Transport das ebenfalls, dann nimm den Weg über <a href="{{HERE}}request/">Anfordern</a>.</p>

<h2>Stand der Prüfung</h2>
<p>ghostdrop und <code>@noble/post-quantum</code> haben kein unabhängiges Audit. X-Wing ist ein Entwurf bei der IETF. Die mitgelieferte Bibliothek ist ein unveränderter Bau aus den noble-Paketen; ihre Prüfsumme liegt neben der Datei.</p>
''',
f'''
<h1>Cryptography</h1>
<p class="lead">The entire cryptography lives in one file of just under 300 lines: <a href="{{GH}}/blob/main/public/js/crypto.js" rel="noopener">crypto.js</a>. It runs unchanged in the browser and on the command line.</p>

<h2>Building blocks</h2>
{CR_TABLE.format(p='Purpose', w='Scheme', enc='Encryption', kdf='Key derivation', pw='Password', it='iterations', kem='Key exchange in request mode', pad='Padding', padv='4 bytes of length, the text, zeros up to the next multiple of 256 bytes', rnd='Randomness').replace('600.000', '600,000')}

<h2>Send</h2>
<ol>
  <li>The browser draws a link key of 256 bits.</li>
  <li>With a password: PBKDF2 turns the password and a random salt into 32 bytes. They serve as the salt for the next step. Without a password it is 32 zero bytes.</li>
  <li>HKDF derives the AES key from the link key and that salt.</li>
  <li>AES-256-GCM encrypts the padded text. The blob's header is authenticated as additional data.</li>
  <li>The blob goes to the server, the link key behind the <code>#</code> of the link.</li>
</ol>
<p>Someone with only the link fails at the password. Someone with only the password has no link key. The server has neither.</p>

<h2>Request</h2>
<ol>
  <li>The recipient's browser generates an X-Wing key pair and a collect token. The public key and the hash of the token go to the server.</li>
  <li>The link carries the first 128 bits of SHA-256 over the public key.</li>
  <li>The sender's browser fetches the public key, compares it with the value in the link and stops if they differ.</li>
  <li>X-Wing yields a shared secret and a ciphertext of 1120 bytes. HKDF derives the AES key from it, with SHA-256 over the public key as the salt.</li>
  <li>The recipient collects the answer with their token and decrypts with the private key.</li>
</ol>
<p>X-Wing combines a classical and a post-quantum scheme. The answer stays confidential as long as one of the two holds.</p>

<h2>Links</h2>
{CR_LINKS}
<p>The part behind the <code>#</code> is not part of the request to the server. The page also sends no referrer.</p>

<h2>Blobs</h2>
{CR_BLOB}
<p>Everything is base64url encoded. The exact description is in the <a href="{{GH}}/blob/main/docs/API.md" rel="noopener">API reference</a>.</p>

<h2>Why send mode has no post-quantum scheme</h2>
<p>In send mode there is nobody the browser could negotiate a key with: the recipient is not there yet. The key has to travel in the link, and the link is as safe as its route. AES-256 itself also withstands quantum computers. If the transport should too, take the route through <a href="{{HERE}}request/">Request</a>.</p>

<h2>State of review</h2>
<p>ghostdrop and <code>@noble/post-quantum</code> have had no independent audit. X-Wing is a draft at the IETF. The bundled library is an unmodified build of the noble packages; its checksum sits next to the file.</p>
''')

# ----------------------------------------------------------------------- tls
TLS_CADDY = code('''
ghostdrop.example.org {
	reverse_proxy 127.0.0.1:8080
}
''')
TLS_NGINX = code('''
ssl_certificate     /etc/ssl/ghostdrop/fullchain.pem;
ssl_certificate_key /etc/ssl/ghostdrop/privkey.pem;
ssl_protocols       TLSv1.2 TLSv1.3;
''')
TLS_CLI = code('export NODE_EXTRA_CA_CERTS=/path/to/ca.pem')
doc('tls', 'HTTPS und Zertifikate', 'HTTPS and certificates',
 'Certificates for a ghostdrop instance: who provides them on Cloudflare, web space and Docker, own certificate authorities, renewal.',
f'''
<h1>HTTPS und Zertifikate</h1>
<p class="lead">ghostdrop selbst spricht nur HTTP. Das Zertifikat hängt immer an dem, was davor steht: Cloudflare, der Webserver deines Hosters oder ein Reverse Proxy.</p>

<h2>Warum es ohne HTTPS nicht geht</h2>
<ul>
  <li>Browser geben die Verschlüsselungsfunktionen (WebCrypto) nur auf HTTPS-Seiten frei. Ohne HTTPS bleibt die Seite stehen, bevor sie etwas verschlüsselt.</li>
  <li>Über HTTP könnte jeder auf dem Weg das JavaScript der Seite austauschen und damit alles mitlesen.</li>
  <li>Einzige Ausnahme ist <code>localhost</code> zum Entwickeln und Testen.</li>
</ul>

<h2>Wer das Zertifikat besorgt</h2>
<table>
  <thead><tr><th>Betriebsart</th><th>Zertifikat</th><th>Erneuerung</th></tr></thead>
  <tbody>
    <tr><th><a href="{{HERE}}cloudflare/">Cloudflare</a></th><td>stellt Cloudflare für die Domain aus</td><td>automatisch</td></tr>
    <tr><th><a href="{{HERE}}self-hosting/">Webspace mit PHP</a></th><td>im Kundenmenü des Hosters einschalten, meist Let's Encrypt</td><td>macht der Hoster</td></tr>
    <tr><th><a href="{{HERE}}docker/">Docker mit Traefik oder nginx</a></th><td>holt der mitgelieferte Proxy bei Let's Encrypt</td><td>automatisch</td></tr>
    <tr><th>Docker hinter eigenem Proxy</th><td>besorgt dein Proxy</td><td>je nach Proxy, siehe unten</td></tr>
  </tbody>
</table>

<h2>Eigener Proxy</h2>
<p><strong>Caddy</strong> holt und erneuert das Zertifikat von sich aus und leitet http auf https um. Die ganze Konfiguration (<code>docker/Caddyfile.example</code>):</p>
{TLS_CADDY}
<p><strong>nginx</strong> braucht ein Zertifikat, das zum Beispiel Certbot besorgt und erneuert. Das vollständige Beispiel liegt in <code>docker/nginx.example.conf</code>.</p>
<p>In beiden Fällen gilt: Der Proxy muss die Adresse des Clients in <code>X-Forwarded-For</code> weitergeben und sollte für ghostdrop kein Zugriffsprotokoll schreiben.</p>

<h2>Internes Netz und eigene Zertifizierungsstelle</h2>
<p>Für eine Instanz, die nur im Firmennetz erreichbar ist, stellt Let's Encrypt kein Zertifikat über den üblichen Weg aus. Nimm die Variante hinter einem eigenen Proxy und gib ihm ein Zertifikat eurer internen Zertifizierungsstelle:</p>
{TLS_NGINX}
<ul>
  <li>Die Browser der Nutzer müssen der Zertifizierungsstelle vertrauen. In Firmennetzen verteilt das meist die Geräteverwaltung.</li>
  <li>Die <a href="{{HERE}}cli/">Kommandozeile</a> braucht die Datei der Zertifizierungsstelle eigens genannt:</li>
</ul>
{TLS_CLI}
<p>Selbstsignierte Zertifikate taugen nur zum Testen. Wer Nutzer daran gewöhnt, Zertifikatswarnungen wegzuklicken, nimmt ihnen den Schutz vor einem ausgetauschten Server.</p>

<h2>Erneuerung und Volumes</h2>
<ul>
  <li>Traefik speichert Zertifikat und Konto im Volume <code>letsencrypt</code>, die nginx-Variante in <code>certs</code> und <code>acme</code>. Lösch diese Volumes nicht mit, wenn du den Stack neu aufsetzt.</li>
  <li>Let's Encrypt begrenzt, wie oft eine Domain in kurzer Zeit ein neues Zertifikat bekommt. Wer die Volumes wiederholt löscht, steht am Ende ohne Zertifikat da.</li>
  <li>Für die Ausstellung müssen die Ports 80 und 443 aus dem Internet erreichbar sein und der DNS-Eintrag muss auf den Server zeigen.</li>
</ul>

<h2>Was ghostdrop schon mitbringt</h2>
<ul>
  <li>Die Seite und die API senden <code>Strict-Transport-Security</code> für sechs Monate. Browser, die einmal da waren, rufen die Instanz danach nur noch über HTTPS auf.</li>
  <li>Die Kommandozeile lehnt Adressen ohne <code>https://</code> ab, außer auf <code>localhost</code>.</li>
</ul>
<p>Sinnvoll obendrauf: TLS 1.2 als Mindestversion im Proxy und ein CAA-Eintrag im DNS, der festlegt, welche Zertifizierungsstellen für die Domain ausstellen dürfen.</p>
''',
f'''
<h1>HTTPS and certificates</h1>
<p class="lead">ghostdrop itself speaks plain HTTP. The certificate always belongs to whatever sits in front: Cloudflare, your hoster's web server or a reverse proxy.</p>

<h2>Why it does not work without HTTPS</h2>
<ul>
  <li>Browsers release the encryption functions (WebCrypto) on HTTPS pages only. Without HTTPS the page stops before it encrypts anything.</li>
  <li>Over HTTP anyone on the path could replace the page's JavaScript and read everything.</li>
  <li>The only exception is <code>localhost</code> for development and testing.</li>
</ul>

<h2>Who provides the certificate</h2>
<table>
  <thead><tr><th>Way of running it</th><th>Certificate</th><th>Renewal</th></tr></thead>
  <tbody>
    <tr><th><a href="{{HERE}}cloudflare/">Cloudflare</a></th><td>issued by Cloudflare for the domain</td><td>automatic</td></tr>
    <tr><th><a href="{{HERE}}self-hosting/">Web space with PHP</a></th><td>switch it on in your hoster's control panel, usually Let's Encrypt</td><td>done by the hoster</td></tr>
    <tr><th><a href="{{HERE}}docker/">Docker with Traefik or nginx</a></th><td>fetched from Let's Encrypt by the proxy that comes with it</td><td>automatic</td></tr>
    <tr><th>Docker behind your own proxy</th><td>provided by your proxy</td><td>depends on the proxy, see below</td></tr>
  </tbody>
</table>

<h2>Your own proxy</h2>
<p><strong>Caddy</strong> fetches and renews the certificate on its own and redirects http to https. The whole configuration (<code>docker/Caddyfile.example</code>):</p>
{TLS_CADDY}
<p><strong>nginx</strong> needs a certificate that Certbot, for example, fetches and renews. The complete example is in <code>docker/nginx.example.conf</code>.</p>
<p>In both cases the proxy has to pass the client's address in <code>X-Forwarded-For</code> and should write no access log for ghostdrop.</p>

<h2>Internal networks and your own certificate authority</h2>
<p>For an instance that is reachable inside a company network only, Let's Encrypt issues no certificate the usual way. Take the variant behind your own proxy and give it a certificate from your internal certificate authority:</p>
{TLS_NGINX}
<ul>
  <li>The users' browsers have to trust the certificate authority. In company networks device management usually distributes it.</li>
  <li>The <a href="{{HERE}}cli/">command line</a> needs to be told the authority's file separately:</li>
</ul>
{TLS_CLI}
<p>Self-signed certificates are for testing only. Getting users used to clicking certificate warnings away takes from them the protection against a swapped server.</p>

<h2>Renewal and volumes</h2>
<ul>
  <li>Traefik keeps certificate and account in the volume <code>letsencrypt</code>, the nginx variant in <code>certs</code> and <code>acme</code>. Do not delete these volumes when you set the stack up again.</li>
  <li>Let's Encrypt limits how often a domain gets a new certificate within a short time. Deleting the volumes again and again leaves you without a certificate.</li>
  <li>For issuance ports 80 and 443 have to be reachable from the internet and the DNS record has to point to the server.</li>
</ul>

<h2>What ghostdrop already brings</h2>
<ul>
  <li>The page and the API send <code>Strict-Transport-Security</code> for six months. Browsers that have visited once call the instance over HTTPS only from then on.</li>
  <li>The command line refuses addresses without <code>https://</code>, except on <code>localhost</code>.</li>
</ul>
<p>Worth adding: TLS 1.2 as the minimum version in the proxy and a CAA record in DNS that states which certificate authorities may issue for the domain.</p>
''')
