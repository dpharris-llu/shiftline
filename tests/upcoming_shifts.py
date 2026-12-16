"""The My day shift shortcut shows roster details and opens the selected date."""
from datetime import datetime, timezone
import shutil
import sys

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, timezone_id="UTC")
    page.clock.set_fixed_time(datetime(2027, 1, 30, 12, tzinfo=timezone.utc))
    page.goto(sys.argv[1])
    expect(page.locator("main h1")).to_be_visible()

    page.get_by_label("Hospital", exact=True).select_option("1")
    page.locator("#persona").select_option("4")
    page.get_by_label("Demo employee").select_option("5")
    page.evaluate("""()=>{
      const next=readDay(plus(date,1))
      next.s=next.s.filter(x=>x.i!==selfId)
      next.s.push({i:selfId,u:1,a:1140,b:1860},{i:selfId,u:0,a:420,b:660})
      db.d[plus(date,1)]=next
      render()
    }""")

    upcoming = page.get_by_role("region", name="Next scheduled shifts")
    row = upcoming.get_by_role("button").first
    expect(row).to_contain_text("Jan 31, 2027")
    expect(row).to_contain_text("Telemetry · 07:00 – 11:00")
    expect(row).to_contain_text("Stepdown · 19:00 – 07:00 +1")
    assert row.inner_text().index("Telemetry") < row.inner_text().index("Stepdown")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    row.click()
    expect(page.get_by_role("heading", name="My schedule")).to_be_visible()
    expect(page.get_by_label("Schedule date")).to_have_value("2027-01-31")
    expect(page.get_by_label("Hospital", exact=True)).to_have_value("1")
    expect(page.get_by_label("Demo employee")).to_have_value("5")
    expect(page.get_by_text("19:00 – 07:00 +1", exact=True)).to_be_visible()
    expect(page.locator('#dock [title="My schedule"]')).to_have_attribute("aria-current", "page")
    browser.close()
    print("Upcoming shift details and navigation passed at phone width")
