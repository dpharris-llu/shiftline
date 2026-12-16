"""Release 3.15 synthetic presence, accepted care, float and handback tests."""

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1]
DAY = "2026-12-14"
SCHEMA = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)


def open_app(page):
    page.clock.set_fixed_time(datetime(2026, 12, 14, 12, tzinfo=timezone.utc))
    page.goto(URL)
    page.set_default_timeout(12000)
    page.wait_for_selector("main h1")


def nav(page, role, title, employee=None):
    page.select_option("#persona", str(role))
    if employee is not None:
        page.select_option('[aria-label="Demo employee"]', str(employee))
    page.locator(f'nav [title="{title}"]').click()


def click(page, name):
    page.locator("main, dialog").get_by_role("button", name=name, exact=True).first.click()


def stored(page):
    return page.evaluate("async()=>{await writeQueue;return readNetwork()}")


def metric(page, name, value):
    box = page.locator(".metrics section").filter(has_text=name)
    expect(box.locator("b")).to_have_text(str(value))


def record(page, action, when, employee=None):
    click(page, action)
    if employee is not None:
        page.select_option("dialog [name=employee]", str(employee))
    page.fill("dialog [name=t]", when)
    if action == "Accept care responsibility":
        page.locator("dialog input[type=checkbox]").check()
    page.locator("dialog").get_by_role("button", name=action, exact=True).click()
    expect(page.locator("dialog")).not_to_be_visible()


def first_handoff(page):
    open_app(page)
    fresh = stored(page)
    SCHEMA.validate(fresh)
    assert "live" not in fresh["sites"][0]["d"][DAY]

    # A single synthetic assignment and minimum make the uncovered minutes explicit.
    page.evaluate("""()=>{
      D.s=D.s.filter(x=>x.u!==0||x.i===0)
      D.acu[0]=[0,0,1,900]
      D.events.push({i:0,u:0,t:900,type:'Clock in'})
      persist('Synthetic presence acceptance scenario')
    }""")
    nav(page, 2, "Live coverage")
    page.fill('[aria-label="Gap history from"]', "15:00")
    page.locator('[aria-label="Gap history from"]').dispatch_event("change")
    page.fill('[aria-label="Board time"]', "15:00")
    page.locator('[aria-label="Board time"]').dispatch_event("change")
    metric(page, "Projected", 1)
    metric(page, "Checked in", 0)
    metric(page, "Care accepted", 0)
    click(page, "Accept care responsibility")
    page.locator("dialog input[type=checkbox]").check()
    page.locator("dialog").get_by_role("button", name="Accept care responsibility").click()
    expect(page.locator("#err")).to_contain_text("Record a check-in")
    page.keyboard.press("Escape")

    nav(page, 4, "Live coverage", 0)
    record(page, "Record check-in", "15:00")
    expect(page.get_by_text("Checked in at 15:00", exact=False)).to_be_visible()
    expect(page.get_by_text("Care confirmation pending", exact=False)).to_be_visible()
    assert page.get_by_role("button", name="Accept care responsibility", exact=True).count() == 0

    nav(page, 2, "Live coverage")
    metric(page, "Checked in", 1)
    metric(page, "Care accepted", 0)
    record(page, "Accept care responsibility", "15:15", 0)
    metric(page, "Care accepted", 1)
    metric(page, "RN short", 0)
    expect(page.get_by_text("15:00–15:15 · 1 RN short · 15 RN-min", exact=True)).to_be_visible()
    assert page.evaluate("liveUnitAt(D,0,914).short===1&&liveUnitAt(D,0,915).short===0")
    data = stored(page)
    SCHEMA.validate(data)
    day = data["sites"][0]["d"][DAY]
    assert [(e["kind"], e["t"]) for e in day["live"]] == [("CheckIn", 900), ("Accept", 915)]
    assert day["events"][0]["type"] == "Clock in"

    page.reload()
    page.wait_for_selector("main h1")
    nav(page, 2, "Live coverage")
    page.fill('[aria-label="Gap history from"]', "15:00")
    page.locator('[aria-label="Gap history from"]').dispatch_event("change")
    page.fill('[aria-label="Board time"]', "15:15")
    page.locator('[aria-label="Board time"]').dispatch_event("change")
    expect(page.get_by_text("15:00–15:15 · 1 RN short · 15 RN-min", exact=True)).to_be_visible()
    assert page.evaluate("liveUnitAt(D,0,1141).confirmed.size===1")  # Remains until an actual release.
    record(page, "Record departure", "19:10", 0)
    assert page.evaluate("liveUnitAt(D,0,1149).confirmed.size===1&&liveUnitAt(D,0,1150).confirmed.size===0")
    assert page.evaluate("liveUnitAt(D,0,1150).checked.size===0")
    page.set_viewport_size({"width": 375, "height": 820})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")


def float_arrival_and_acceptance(page):
    open_app(page)
    nav(page, 2, "Live coverage")
    record(page, "Record check-in", "07:00", 0)
    record(page, "Accept care responsibility", "07:00", 0)
    page.evaluate("edit(-1,0,660,900,14)")
    click(page, "Save shift")
    nav(page, 2, "Staffing requests")
    click(page, "Request RN")
    page.fill("[name=a]", "11:15")
    page.fill("[name=b]", "14:45")
    click(page, "Submit staffing request")
    nav(page, 0, "Staffing requests")
    click(page, "Choose nurse")
    page.select_option("[name=i]", "0")
    click(page, "Send offer")
    nav(page, 4, "Staffing requests", 0)
    click(page, "Accept offer")
    nav(page, 2, "Staffing requests")
    click(page, "Review release")
    page.locator("dialog input[type=checkbox]").check()
    click(page, "Release nurse")
    assert page.evaluate("!presenceAt(D,db.staff[0].id,660)&&!responsibilityAt(D,db.staff[0].id,660)")
    record(page, "Record check-in", "11:15")
    expect(page.get_by_text("Physical check-in · 11:15", exact=True)).to_be_visible()
    assert page.evaluate("liveUnitAt(D,1,675).checked.size===1&&liveUnitAt(D,1,675).confirmed.size===0")
    click(page, "Confirm arrival")
    page.fill("[name=t]", "11:22")
    page.locator("dialog input[type=checkbox]").check()
    click(page, "Confirm handoff")
    expect(page.get_by_text("Accepted 11:22", exact=False)).to_be_visible()
    assert page.evaluate("count(8,674)===1&&count(8,675)===0")
    assert page.evaluate("liveUnitAt(D,1,681).confirmed.size===0&&liveUnitAt(D,1,682).confirmed.size===1")
    data = stored(page)
    SCHEMA.validate(data)
    case_id = data["sites"][0]["staffing"][0]["id"]
    assert [(e["kind"], e["t"]) for e in data["sites"][0]["d"][DAY]["live"] if e.get("caseId")==case_id] == [
        ("Release",660),("Depart",660),("CheckIn",675),("Accept",682)
    ]


def actual_break_and_absence(page):
    open_app(page)
    nav(page, 2, "Live coverage")
    record(page, "Record check-in", "07:00", 0)
    record(page, "Accept care responsibility", "07:00", 0)
    record(page, "Record check-in", "13:55", 14)
    page.evaluate("""()=>{
      const slot=newBreak(D.s.find(x=>x.i===0&&x.u===0),'Meal',840,30)
      slot.relief=db.staff[14].id
      D.breaks=[slot]
      persist('Synthetic break')
    }""")
    nav(page, 2, "Break management")
    click(page, "Start")
    page.locator("dialog input[type=checkbox]").check()
    click(page, "Start break")
    assert page.evaluate("liveUnitAt(D,0,870).confirmed.has(db.staff[14].id)")
    assert page.evaluate("!liveUnitAt(D,0,870).confirmed.has(db.staff[0].id)")
    click(page, "Complete")
    page.fill("[name=end]", "14:40")
    page.locator("dialog input[type=checkbox]").check()
    click(page, "Confirm")
    assert page.evaluate("liveUnitAt(D,0,879).confirmed.has(db.staff[14].id)&&liveUnitAt(D,0,880).confirmed.has(db.staff[0].id)")
    assert page.evaluate("!liveUnitAt(D,0,880).confirmed.has(db.staff[14].id)")
    nav(page, 2, "Call-outs")
    click(page, "Report call-out")
    page.fill("[name=a]", "15:00")
    page.fill("[name=b]", "16:00")
    click(page, "Report and request replacement")
    expect(page.get_by_text("Unavailable 15:00–16:00", exact=False)).to_be_visible()
    assert page.evaluate("liveUnitAt(D,0,899).confirmed.has(db.staff[0].id)")
    assert page.evaluate("!liveUnitAt(D,0,900).confirmed.has(db.staff[0].id)&&!liveUnitAt(D,0,960).confirmed.has(db.staff[0].id)")
    SCHEMA.validate(stored(page))


SCHEMA.validate(json.loads(Path("docs/example.json").read_text()))
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for case in [first_handoff, float_arrival_and_acceptance, actual_break_and_absence]:
        with browser.new_context(timezone_id="UTC") as context:
            page = context.new_page()
            errors = []
            context.on("weberror", lambda error: errors.append(str(error.error)))
            case(page)
            assert not errors, errors
            print(case.__name__ + " passed", flush=True)
