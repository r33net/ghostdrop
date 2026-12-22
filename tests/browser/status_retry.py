"""GD-13: after a failed status check the page checks again by itself.

Run against a local instance (npm run dev):
  python3 tests/browser/status_retry.py [http://127.0.0.1:8080/]
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"

with sync_playwright() as p:
    browser = p.chromium.launch()
    context = browser.new_context(locale="de-DE")
    setup = context.new_page()
    setup.goto(BASE)
    setup.click("#tab-request")
    setup.click("#request-submit")
    setup.wait_for_selector("#request-result:visible")
    setup.click("#tab-send")
    setup.fill("#send-text", "status")
    setup.click("#send-submit")
    setup.wait_for_selector("#send-result:visible")
    setup.close()

    page = context.new_page()
    errors, calls = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install()
    down = lambda route: route.abort()
    page.route(lambda url: "a=request.get" in url or "a=secret.receipt" in url, down)
    page.goto(BASE)
    page.click("#tab-status")
    page.wait_for_timeout(500)
    page.click("#tab-send")  # the checks must also run while another tab is open
    body = page.inner_text("#request-list") + page.inner_text("#sent-list")
    assert body.count("Status unbekannt") >= 2, body

    # The server is back. No tab switch, no reload: only time passes.
    page.unroute(lambda url: "a=request.get" in url or "a=secret.receipt" in url)
    page.unroute_all()
    page.on("request", lambda r: calls.append(r.url.split("a=")[-1].split("&")[0]) if "a=" in r.url else None)
    page.clock.run_for(15_000)
    page.wait_for_timeout(800)
    assert "request.get" in calls and "secret.receipt" in calls, calls
    body = page.inner_text("#request-list") + page.inner_text("#sent-list")
    assert "Status unbekannt" not in body, body
    assert not errors, errors
    browser.close()
print("ok")
