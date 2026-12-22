"""GD-03: a full browser storage must not leave a request link without its key.

Run against a local instance (npm run dev), needs Playwright for Python:
  python3 tests/browser/storage_full.py [http://127.0.0.1:8080/]
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"
FULL = """(() => { const orig = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (k.startsWith('ghostdrop-requests') || k.startsWith('ghostdrop-sent')) throw new DOMException('full', 'QuotaExceededError');
    return orig.call(this, k, v); }; })();"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(locale="de-DE")
    errors, actions = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: actions.append(r.url.split("a=")[-1]) if r.method == "POST" else None)
    page.add_init_script(FULL)
    page.goto(BASE)
    page.click("#tab-request")
    page.click("#request-submit")
    page.wait_for_selector("#request-error:visible", timeout=10000)
    assert not page.is_visible("#request-result"), "request link shown although the key was not stored"
    page.wait_for_timeout(500)
    assert actions == ["request.create", "request.cancel"], actions
    page.click("#tab-send")
    page.fill("#send-text", "test")
    page.click("#send-submit")
    page.wait_for_selector("#send-result:visible", timeout=10000)
    assert page.is_visible("#send-done-unsaved"), "no hint that the receipt is not kept"
    assert not errors, errors
    browser.close()
print("ok")
