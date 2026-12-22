"""GD-10: a message that could not be sent must not block the chat.

The first message fails on every attempt (no connection). The next message
then sends it again with its number first, and both arrive in order.
Run against a local instance (npm run dev):
  python3 tests/browser/chat_retry.py [http://127.0.0.1:8080/]
"""
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080/"

with sync_playwright() as p:
    browser = p.chromium.launch()
    a = browser.new_context(locale="de-DE").new_page()
    b = browser.new_context(locale="de-DE").new_page()
    errors = []
    for page in (a, b):
        page.on("pageerror", lambda e: errors.append(str(e)))
    a.goto(BASE)
    a.click("#tab-chat")
    a.click("#chat-start")
    a.wait_for_selector("#chat-link:visible")
    b.goto(a.inner_text("#chat-link"))
    b.click("#chat-join")
    for page in (a, b):
        page.wait_for_selector("#chat-confirm:visible", timeout=15000)
        page.click("#chat-confirm")
    for page in (a, b):
        page.wait_for_selector("#chat-text:visible", timeout=15000)

    offline = {"on": True}
    a.route(lambda url: "a=chat.send" in url, lambda route: route.abort() if offline["on"] else route.continue_())
    a.fill("#chat-text", "erste Nachricht")
    a.click("#chat-send")
    a.wait_for_selector(".chat-me.chat-failed", timeout=20000)

    offline["on"] = False
    a.fill("#chat-text", "zweite Nachricht")
    a.click("#chat-send")
    for _ in range(60):
        if len(b.query_selector_all("#chat-log .chat-peer")) >= 2:
            break
        b.wait_for_timeout(250)
    got = [t.strip() for t in b.eval_on_selector_all("#chat-log .chat-peer .chat-text", "els => els.map(e => e.textContent)")]
    assert got == ["erste Nachricht", "zweite Nachricht"], got
    assert a.query_selector(".chat-me.chat-failed") is None, "the first message is still marked as failed"
    assert not errors, errors
    browser.close()
print("ok")
