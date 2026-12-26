"""A fetched secret stays on screen, whatever else happens in the tab.

It is off the server by then and cannot be fetched again. Three cases: another
link opens while the fetch runs, another link opens while the password is
checked, and a running chat ends. Run against a local instance (npm run dev):
  python3 tests/browser/reveal.py [http://127.0.0.1:8080/]
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"

CREATE = """async ([text, password]) => {
  const gd = await import('./js/crypto.js');
  const api = await import('./js/api.js');
  const pow = await import('./js/pow.js');
  const sealed = await gd.sealSecret(text, password || undefined);
  const { challenge, bits } = await (await fetch('api/?a=challenge')).json();
  const proof = { challenge, nonce: await pow.solve(challenge, bits) };
  const reply = await fetch('api/?a=secret.create', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ blob: sealed.blob, ttl: 3600, pow: proof }) });
  return `s/${(await reply.json()).id}/${sealed.key}`;
}"""
GO = "(hash) => { location.hash = hash }"

with sync_playwright() as p:
    browser = p.chromium.launch()
    errors = []

    def new_page():
        page = browser.new_context(locale="de-DE").new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE)
        return page

    maker = new_page()
    make = lambda text, password="": maker.evaluate(CREATE, [text, password])

    # 1. Another link while the fetch runs.
    page = new_page()
    page.add_init_script("""(() => { const orig = window.fetch;
      window.fetch = async (url, options) => {
        const reply = await orig(url, options);
        if (String(url).includes('a=secret.take')) await new Promise((r) => setTimeout(r, 1000));
        return reply;
      }; })();""")
    page.goto(BASE)
    page.evaluate(GO, make("erstes"))
    page.click("#reveal-button")
    page.wait_for_timeout(300)
    page.evaluate(GO, make("zweites"))
    page.wait_for_selector("#reveal-text:visible")
    page.wait_for_timeout(500)
    assert page.inner_text("#reveal-text") == "erstes", page.inner_text("#reveal-text")
    assert "#" not in page.url, page.url

    # 2. Another link while the password is checked, wrong password first.
    page = new_page()
    page.evaluate(GO, make("mit Passwort", "richtig"))
    page.click("#reveal-button")
    other = make("anderes")
    for typed in ("falsch", "richtig"):
        page.wait_for_selector("#reveal-password:visible")
        page.fill("#reveal-password", typed)
        page.evaluate("(hash) => { document.querySelector('#reveal-password-submit').click(); location.hash = hash }", other)
        page.wait_for_timeout(200)
        if typed == "falsch":
            page.wait_for_selector("#reveal-password-error:visible", timeout=15000)
    page.wait_for_selector("#reveal-text:visible", timeout=15000)
    page.wait_for_timeout(500)
    assert page.inner_text("#reveal-text") == "mit Passwort", page.inner_text("#reveal-text")

    # 3. A chat ends behind the secret; on the chat screen it still says so.
    a, b = new_page(), new_page()
    a.click("#tab-chat")
    a.click("#chat-start")
    a.wait_for_selector("#chat-link:visible")
    b.goto(a.inner_text("#chat-link"))
    b.click("#chat-join")
    for side in (a, b):
        side.wait_for_selector("#chat-confirm:visible", timeout=15000)
        side.click("#chat-confirm")
    for side in (a, b):
        side.wait_for_selector("#chat-text:visible", timeout=15000)
    a.evaluate(GO, make("neben dem Chat"))
    a.click("#reveal-button")
    a.wait_for_selector("#reveal-text:visible")
    b.locator("button:visible", has_text="Beenden").first.click()
    b.wait_for_selector('#view-chat > [data-state="ended"]:visible')
    assert b.is_visible("#back"), "no way back from the ended chat"
    a.wait_for_timeout(4000)
    assert a.is_visible("#reveal-text") and a.inner_text("#reveal-text") == "neben dem Chat"
    assert not errors, errors
    browser.close()
print("ok")
