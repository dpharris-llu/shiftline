"""Browser checks for optional coverage and staffing priority. Pass a local server URL."""
import json
from pathlib import Path
import shutil
import sys
from datetime import datetime, timezone
from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1360, "height": 900}, timezone_id="UTC")
    page.clock.set_fixed_time(datetime(2026, 12, 14, 12, tzinfo=timezone.utc))
    page.goto(sys.argv[1])
    expect(page.locator("main h1")).to_be_visible()
    page.select_option("#persona", "1")

    def nav(title):
        page.locator(f'nav [title="{title}"]').click()

    def button(text):
        return page.locator("main,dialog").get_by_role("button", name=text, exact=True)

    def save(text):
        button(text).click()
        expect(page.locator("dialog")).to_be_hidden()
        page.evaluate("writeQueue")

    nav("Nurses")
    button("＋ Add nurse").click()
    page.get_by_label("Demo name").fill("Sample RN")
    expect(page.get_by_label("Bargaining unit")).to_have_value("none")
    save("Save")
    for unit in ("sample-rn", "none"):
        page.locator(".employee").filter(has_text="H1-RN001").get_by_role("button", name="Edit", exact=True).click()
        page.get_by_label("Bargaining unit").select_option(unit)
        page.get_by_label("Seniority date").fill("2015-04-01")
        save("Save")
        assert page.evaluate("db.staff[0].bargainingUnit??'none'") == unit
    nav("Hospital policies")
    button("Edit shift priority").click()
    page.get_by_label("Enforcement").select_option("exception")
    save("Save priority")
    page.evaluate("""()=>{
      for(let n=0;n<7;n++){
        const d=plus(date,n), day=db.d[d]=readDay(d)
        day.s=day.s.filter(x=>x.i>1)
      }
      for(const i of [0,1])Object.assign(db.staff[i],{kind:'Full-time',specialties:[specialties[0]]})
      db.staff[1].seniorityDate='2009-01-01'
      const r=addCoverageRequest(date,0,660,780,'Routine','Open shift')
      r.specialty=specialties[0]
      stepJob(r,'Open','Test staffing')
      return writeQueue
    }""")
    button("Choose nurse").click()
    expect(page.get_by_label("Qualified candidates")).to_have_value("1")
    page.get_by_label("Qualified candidates").select_option("0")
    expect(page.locator(".priorityReview")).to_contain_text("Priority 2 of 2")
    page.get_by_label("Priority override reason").fill("Continuity of care")
    save("Send offer")
    snapshot = page.evaluate("async()=>{await writeQueue;return readNetwork()}")
    Draft202012Validator(json.loads(Path("docs/storage.schema.json").read_text()),
                         format_checker=FormatChecker()).validate(snapshot)
    decision = snapshot["sites"][0]["staffing"][0]["history"][-1]["priorityDecision"]
    assert decision["reason"] == "Continuity of care"
    assert decision["first"]["employeeId"] == "H1-RN002"
    page.reload()
    nav("Staffing requests")
    page.get_by_text("History · 2 events").click()
    expect(page.locator(".priorityReview")).to_contain_text("Continuity of care")
    browser.close()
    print("Optional coverage, priority order, override and browser reload passed")
