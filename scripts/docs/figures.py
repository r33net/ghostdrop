# One-off generator for the documentation figures. The SVG files are the
# source of truth afterwards.
import pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent.parent / 'site' / 'img'
STYLE = '''<style>
  :root { --surface: #ffffff; --ink: #14242b; --muted: #52636a; --line: #8a9a9c; --accent: #0f5c6e; --soft: #cfe3e7; }
  @media (prefers-color-scheme: dark) {
    :root { --surface: #172226; --ink: #e6ecea; --muted: #a3b4b3; --line: #6c8185; --accent: #74c4d2; --soft: #24464d; }
  }
  .frame { fill: var(--surface); stroke: var(--line); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 12px; }
  .sans { font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; font-size: 12px; }
  .ink { fill: var(--ink); } .muted { fill: var(--muted); } .accent { fill: var(--accent); font-weight: 700; }
  .stroke { fill: none; stroke: var(--ink); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .stroke-muted { fill: none; stroke: var(--line); stroke-width: 1.5; stroke-linecap: round; }
  .stroke-accent { fill: none; stroke: var(--accent); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
  .dash { stroke-dasharray: 4 4; }
  .box { fill: var(--surface); stroke: var(--ink); stroke-width: 1.5; }
  .badge { fill: var(--surface); stroke: var(--accent); stroke-width: 1.5; }
  .num { fill: var(--accent); font-weight: 700; font-size: 11px; text-anchor: middle; }
  .head { fill: var(--accent); }
  .label { font-weight: 650; text-anchor: middle; }
</style>'''

def badge(x, y, n):
    return f'<circle class="badge" cx="{x}" cy="{y}" r="9"/><text class="sans num" x="{x}" y="{y + 4}">{n}</text>'

def bracket(x1, x2, y=48, cls='stroke-muted'):
    return f'<path class="{cls}" d="M{x1 + 2} {y}v5H{x2 - 2}v-5"/>'

# ---- anatomy of a one-time link -------------------------------------------
segs = [(20, 151, 'https://ghostdrop.de/', 'muted'), (183, 94, '#s/GfHQ…JkTg/', 'ink'), (281, 58, '8vKx…3Qw', 'accent')]
parts = [f'<rect class="frame" x="1" y="1" width="358" height="94" rx="6"/>',
         '<path class="stroke-accent dash" d="M177 14V82"/>']
for i, (x, w, text, cls) in enumerate(segs, 1):
    parts.append(f'<text class="mono {cls}" x="{x}" y="38" textLength="{w}" lengthAdjust="spacingAndGlyphs">{text}</text>')
    parts.append(bracket(x, x + w, cls='stroke-accent' if cls == 'accent' else 'stroke-muted'))
    parts.append(badge(x + w / 2, 72, i))
(OUT / 'link.svg').write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 96" width="360" height="96" role="img">\n{STYLE}\n' + '\n'.join(parts) + '\n</svg>\n', encoding='utf-8')

# ---- request mode as a sequence -------------------------------------------
def request(you, server, sender):
    xs = (60, 180, 300)
    p = ['<rect class="frame" x="1" y="1" width="358" height="248" rx="6"/>',
         '<defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="head" d="M0 0L8 4L0 8z"/></marker></defs>']
    for x, name in zip(xs, (you, server, sender)):
        p.append(f'<path class="stroke-muted dash" d="M{x} 46V236"/>')
        p.append(f'<rect class="box" x="{x - 44}" y="16" width="88" height="30" rx="5"/>')
        p.append(f'<text class="sans ink label" x="{x}" y="35">{name}</text>')
    arrow = lambda d, cls='stroke-accent': f'<path class="{cls}" marker-end="url(#a)" d="{d}"/>'
    # 1: public key to the server
    p += [arrow('M60 78H172'), badge(120, 78, 1)]
    # 2: the link travels past the server, by mail or chat
    p += [arrow('M60 114H170a10 10 0 0 1 20 0H292', 'stroke-accent dash'), badge(240, 114, 2)]
    # 3: the sender's browser fetches the public key
    p += [arrow('M180 150H292'), badge(240, 150, 3)]
    # 4: the encrypted answer goes to the server
    p += [arrow('M300 186H188'), badge(240, 186, 4)]
    # 5: collected and deleted
    p += [arrow('M180 222H68'), badge(120, 222, 5)]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 250" width="360" height="250" role="img">\n{STYLE}\n' + '\n'.join(p) + '\n</svg>\n'
(OUT / 'request-de.svg').write_text(request('Du', 'Server', 'Absender'), encoding='utf-8')
(OUT / 'request-en.svg').write_text(request('You', 'Server', 'Sender'), encoding='utf-8')
print('ok')
