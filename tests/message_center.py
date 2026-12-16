"""The top-bar inbox follows the recipient and preserves separate read state."""
from datetime import datetime, timezone
import shutil
import sys

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, timezone_id="UTC")
    page.set_default_timeout(12000)
    page.clock.set_fixed_time(datetime(2026, 12, 14, 12, tzinfo=timezone.utc))
    page.goto(sys.argv[1])
    expect(page.locator("main h1")).to_be_visible()

    def topbar():
        return page.locator("#tools .message-icon")

    def action(name):
        return page.locator("main, dialog").get_by_role("button", name=name, exact=True)

    def role(value):
        page.locator("#persona").select_option(str(value))

    role(1)
    page.locator("#dock").get_by_role("button", name="More").click()
    page.locator('nav [title="Published roster"]').click()
    action("Review draft").click()
    action("Approve draft").click()
    action("Publish roster").click()
    if page.locator("[name=plan]").count():
        page.fill("[name=plan]", "Synthetic staffing follow-up")
    action("Publish version").click()
    expect(page.get_by_text("Published roster v1", exact=False)).to_be_visible()

    role(4)
    page.get_by_label("Demo employee").select_option("1")
    expect(topbar()).to_have_accessible_name("Message Center · 1 unread")
    topbar().click()
    expect(page.get_by_role("heading", name="Message Center")).to_be_focused()
    expect(page.get_by_role("heading", name="Roster change awaiting acknowledgment", exact=False)).to_be_visible()
    for width in (320,390):
        page.set_viewport_size({"width":width,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    action("Open published roster").click()
    expect(topbar()).to_have_accessible_name("Message Center")
    expect(page.get_by_role("heading", name="Roster response · Delivered")).to_be_visible()

    page.reload()
    expect(page.locator("main h1")).to_be_visible()
    page.get_by_label("Demo employee").select_option("1")
    expect(topbar()).to_have_accessible_name("Message Center")
    topbar().click()
    expect(page.get_by_role("heading", name="Roster change awaiting acknowledgment", exact=True)).to_be_visible()
    page.locator('#dock [title="Dashboard"]').click()
    page.get_by_label("Demo employee").select_option("2")
    expect(topbar()).to_have_accessible_name("Message Center · 1 unread")
    page.get_by_label("Hospital", exact=True).select_option("1")
    expect(topbar()).to_have_accessible_name("Message Center")
    page.get_by_label("Hospital", exact=True).select_option("0")
    role(0)
    page.evaluate("""()=>{
      const request=addCoverageRequest(date,1,660,900,'Urgent','Synthetic unit need')
      stepJob(request,'Open','Synthetic staffing request')
    }""")
    expect(topbar()).to_have_accessible_name("Message Center · 1 unread")
    topbar().click()
    expect(page.get_by_role("heading", name="Staffing request needs an offer", exact=False)).to_be_visible()
    action("Mark all as read").click()
    expect(topbar()).to_have_accessible_name("Message Center")
    expect(action("Open staffing requests")).to_be_visible()
    action("Open staffing requests").click()
    expect(page.get_by_role("heading", name="Staffing requests", exact=True)).to_be_visible()
    browser.close()
    print("Message Center role, site, read state, action links and phone layout passed")
