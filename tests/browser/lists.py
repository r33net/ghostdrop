"""The status lists never cost a key or an answer.

A wrong clock, a 404 page from a proxy and a click by mistake must not delete
the key of an open request; a question on screen survives the check every
minute; with full storage a sent entry still shows; two chat messages that
failed both arrive later. Run against a local instance (npm run dev):
  python3 tests/browser/lists.py [http://127.0.0.1:8080/]
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"
KEYS = "() => Object.keys(localStorage).filter((k) => k.startsWith('ghostdrop-requests:')).length"

with sync_playwright() as p:
    browser = p.chromium.launch()
    errors = []

    def new_page(context=None):
        page = (context or browser.new_context(locale="de-DE", bypass_csp=True)).new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        return page

    def request(page):
        page.goto(BASE)
        page.click("#tab-request")
        page.click("#request-submit")
        page.wait_for_selector("#request-result:visible")
        return page.inner_text("#request-link")

    # 1. The clock of the device is a year ahead: the answer can still be opened.
    context = browser.new_context(locale="de-DE", bypass_csp=True)
    page = new_page(context)
    link = request(page)
    sender = new_page()
    sender.goto(link)
    sender.fill("#answer-text", "trotz falscher Uhr")
    sender.click("#answer-submit")
    sender.wait_for_selector('#view-answer > [data-state="done"]:visible')
    page.close()
    page = new_page(context)
    page.add_init_script("(() => { const now = Date.now; Date.now = () => now() + 366 * 864e5; })()")
    page.goto(BASE + "#status")
    page.wait_for_selector(".item-answered")
    page.click("#request-list .btn-primary")
    page.wait_for_selector("#request-list output")
    assert page.inner_text("#request-list output") == "trotz falscher Uhr"

    # 2. Withdrawing asks first, and the question survives a new drawing.
    context = browser.new_context(locale="de-DE", bypass_csp=True)
    page = new_page(context)
    page.clock.install()
    request(page)
    page.click("#tab-status")
    page.click("#request-list >> text=Zurückziehen")
    assert page.evaluate(KEYS) == 1
    page.clock.run_for(65_000)
    page.wait_for_timeout(500)
    assert page.is_visible("text=Jetzt zurückziehen"), page.inner_text("#request-list")

    # 3. A 404 page without the API's code keeps the key and says what happened.
    page.route(lambda url: "a=request.cancel" in url, lambda r: r.fulfill(status=404, content_type="text/html", body="<h1>Not Found</h1>"))
    page.click("text=Jetzt zurückziehen")
    page.wait_for_selector("#request-list .notice-warn")
    assert page.evaluate(KEYS) == 1
    page.unroute_all()
    page.click("#request-list >> text=Zurückziehen")
    page.click("text=Jetzt zurückziehen")
    page.wait_for_function(f"({KEYS})() === 0")

    # 4. Full storage: the sent entry shows for this page view and can go again.
    page = new_page()
    page.add_init_script("""(() => { const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('ghostdrop-sent')) throw new DOMException('full', 'QuotaExceededError');
        return set.call(this, key, value);
      }; })()""")
    page.goto(BASE)
    page.fill("#send-text", "voll")
    page.click("#send-submit")
    page.wait_for_selector("#send-result:visible")
    page.click("#tab-status")
    assert page.locator("#sent-list > li").count() == 1
    page.click("#sent-list >> text=Aus Liste entfernen")
    assert page.locator("#sent-list > li").count() == 0

    # 5. Two chat messages fail one after the other, the third brings all of them.
    a, b = new_page(), new_page()
    a.goto(BASE)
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
    a.route(lambda url: "a=chat.send" in url, lambda route: route.abort())
    for count, text in enumerate(("eins", "zwei"), 1):
        a.fill("#chat-text", text)
        a.click("#chat-send")
        a.wait_for_function(f"document.querySelectorAll('.chat-failed').length === {count}", timeout=30000)
    a.unroute_all()
    a.fill("#chat-text", "drei")
    a.click("#chat-send")
    b.wait_for_function("document.querySelectorAll('#chat-log .chat-peer').length === 3", timeout=20000)
    got = b.eval_on_selector_all("#chat-log .chat-peer .chat-text", "els => els.map(e => e.textContent)")
    assert got == ["eins", "zwei", "drei"], got
    assert a.locator(".chat-failed").count() == 0
    a.locator("button:visible", has_text="Beenden").first.click()
    a.wait_for_function("document.querySelector('#chat-ended-note').textContent.startsWith('Auf dem Server liegt nichts mehr')")

    assert not errors, errors
    browser.close()
print("ok")
