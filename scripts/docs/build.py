# Generates the documentation pages under site/docs/ (several pages with a
# sidebar, German and English in one file). Texts live in content.py and
# docker_page.py. Run from the repository root: python3 scripts/docs/build.py
import pathlib, html as h
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent / 'site'
V = '21'
GH = 'https://github.com/r33net/ghostdrop'

GROUPS = [
    (('Benutzen', 'Using it'), ['', 'send', 'request', 'security']),
    (('Werkzeuge', 'Tools'), ['cli', 'chat', 'api']),
    (('Selbst betreiben', 'Run it yourself'), ['self-hosting', 'cloudflare', 'docker', 'tls', 'configuration']),
    (('Hintergrund', 'Background'), ['crypto']),
]
PAGES = {}

def doc(slug, de, en, desc, body_de, body_en):
    PAGES[slug] = dict(de=de, en=en, desc=desc, body_de=body_de, body_en=body_en)

def code(text):
    return '<pre><code>' + h.escape(text.strip('\n')) + '</code></pre>'

def both(de, en):
    return f'<span lang="de">{de}</span><span lang="en">{en}</span>'

exec((HERE / 'content.py').read_text(encoding='utf-8'))

ORDER = [slug for _, slugs in GROUPS for slug in slugs]
assert set(ORDER) == set(PAGES), set(ORDER) ^ set(PAGES)

import re
def en_ids(body):
    """Both languages share one file: give the English anchors their own ids."""
    body = re.sub(r' id="([\w-]+)"', r' id="\1-en"', body)
    return re.sub(r'(href="(?!https?:)[^"#]*#)([\w-]+)"', r'\1\2-en"', body)

def render(slug):
    p = PAGES[slug]
    up = '../' if slug == '' else '../../'
    here = '' if slug == '' else '../'
    href = lambda s: (here or './') if s == '' else f'{here}{s}/'
    side = []
    for (gde, gen), slugs in GROUPS:
        items = '\n'.join(
            f'      <li><a href="{href(s)}"{" aria-current=\"page\"" if s == slug else ""}>{both(PAGES[s]["de"], PAGES[s]["en"])}</a></li>'
            for s in slugs)
        side.append(f'    <p class="docnav-group">{both(gde, gen)}</p>\n    <ul>\n{items}\n    </ul>')
    i = ORDER.index(slug)
    prev = ORDER[i - 1] if i > 0 else None
    nxt = ORDER[i + 1] if i + 1 < len(ORDER) else None
    pager = '<nav class="pager" aria-label="Pages">\n'
    pager += f'  <a class="pager-prev" href="{href(prev)}">{both(PAGES[prev]["de"], PAGES[prev]["en"])}</a>\n' if prev is not None else '  <span></span>\n'
    pager += f'  <a class="pager-next" href="{href(nxt)}">{both(PAGES[nxt]["de"], PAGES[nxt]["en"])}</a>\n' if nxt is not None else ''
    pager += '</nav>'
    nl = '\n'
    out = f'''<!doctype html>
<html lang="en" data-title-de="{p['de']} · ghostdrop Doku" data-title-en="{p['en']} · ghostdrop docs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="description" content="{p['desc']}">
<meta name="color-scheme" content="light dark">
<title>{p['en']} · ghostdrop docs</title>
<link rel="icon" href="{up}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="{up}css/ghostdrop.css?v={V}">
</head>
<body>
<div class="page page-docs">

<header class="head">
  <a class="brand" href="{up}" aria-label="ghostdrop">
    <svg class="brand-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
      <path d="M6 28V14a10 10 0 0 1 20 0v14l-3.4-3-3.3 3-3.3-3-3.3 3-3.3-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-dasharray="3.2 2.4"/>
      <circle cx="12.5" cy="14.5" r="1.6" fill="currentColor"/>
      <circle cx="19.5" cy="14.5" r="1.6" fill="currentColor"/>
    </svg>
    <span class="brand-name">ghostdrop</span>
  </a>
  <nav class="nav" aria-label="ghostdrop">
    <a href="{up}" data-i18n="nav.tool">Tool</a>
    <a href="{up}docs/" aria-current="page" data-i18n="nav.docs">Docs</a>
    <a href="{up}faq/" data-i18n="nav.faq">FAQ</a>
    <a href="{GH}" rel="noopener" data-i18n="nav.source">GitHub</a>
  </nav>
  <div class="lang" role="group" aria-label="Language">
    <button type="button" data-lang="de">DE</button>
    <button type="button" data-lang="en">EN</button>
  </div>
</header>

<div class="docs">
  <nav class="docnav" aria-label="Documentation">
{nl.join(side)}
  </nav>

  <main class="prose">
<div lang="de">
{p['body_de'].strip()}
</div>

<div lang="en">
{en_ids(p['body_en'].strip())}
</div>

{pager}
  </main>
</div>

<footer class="foot">
  <span><a href="{GH}" rel="noopener">ghostdrop</a> <span data-i18n="foot.by">by</span> <a href="https://www.r33net.de/" rel="noopener">r33net.de</a>, <span data-i18n="foot.license">open source under Apache-2.0</span></span>
  <span class="foot-legal">
    <a id="foot-imprint" hidden data-i18n="foot.imprint"></a>
    <a id="foot-privacy" hidden data-i18n="foot.privacy"></a>
  </span>
</footer>

</div>
<script src="{up}config.js?v=2"></script>
<script type="module" src="{up}js/page.js?v={V}"></script>
</body>
</html>
'''
    folder = ROOT / 'docs' / slug
    folder.mkdir(parents=True, exist_ok=True)
    (folder / 'index.html').write_text(out.replace('{UP}', up).replace('{HERE}', here or './').replace('{GH}', GH), encoding='utf-8')
    print(slug or '(index)', len(out))

for slug in ORDER:
    render(slug)
