"""GD-11: a late answer for an older link must not take over the page.

Two request links in the same tab; the check for the first one is held back
until the second one is on screen. Run against a local instance (npm run dev):
  python3 tests/browser/navigation.py [http://127.0.0.1:8080/]
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"

with sync_playwright() as p:
    browser = p.chromium.launch()
    home = browser.new_page(locale="de-DE")
    links = []
    for _ in range(2):
        home.goto(BASE)
        home.click("#tab-request")
        home.click("#request-submit")
        home.wait_for_selector("#request-result:visible")
        links.append(home.inner_text("#request-link"))
    first, second = links
    first_id, second_id = first.split("#r/")[1].split("/")[0], second.split("#r/")[1].split("/")[0]

    page = browser.new_page(locale="de-DE")
    errors, answered = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    # Hold back the check for the first link inside the page, so the second
    # one is answered first.
    page.add_init_script("""(() => { const orig = window.fetch;
      window.fetch = async (url, options) => {
        if (window.__hold && String(url).includes('a=request.get') && String(url).includes(window.__hold)) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        return orig(url, options);
      }; })();""")
    page.on("request", lambda r: answered.append(r.post_data) if "a=request.answer" in r.url else None)

    page.goto(BASE)
    page.evaluate("(id) => { window.__hold = id }", first_id)
    page.evaluate("(url) => { location.hash = new URL(url).hash }", first)
    page.wait_for_timeout(100)
    page.evaluate("(url) => { location.hash = new URL(url).hash }", second)
    page.wait_for_timeout(2500)  # the held-back answer for the first link arrives now
    shown = page.inner_text("#answer-fp")
    expected = page.evaluate("async (fp) => (await import('./js/crypto.js')).formatFingerprint(fp)", second.split("/")[-1])
    assert shown == expected, ("fingerprint of the wrong link on screen", shown, expected)
    page.fill("#answer-text", "für den zweiten Link")
    page.click("#answer-submit")
    page.wait_for_timeout(2000)
    assert answered and second_id in answered[0] and first_id not in answered[0], answered
    assert not errors, errors
    browser.close()
print("ok")
