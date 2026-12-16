"""Release 3.12 browser evidence for combined work, rest, approvals and overruns."""

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1]
DAY = "2026-12-14"
NEXT = "2026-12-15"
RN = 244
SCHEMA = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)


def open_app(page):
    page.clock.set_fixed_time(datetime(2026, 12, 14, 12, tzinfo=timezone.utc))
    page.goto(URL)
    page.set_default_timeout(12000)
    page.wait_for_selector("main h1")


def nav(page, role, tab, employee=None):
    page.select_option("#persona", str(role))
    if employee is not None:
        page.select_option('[aria-label="Demo employee"]', str(employee))
    page.locator(f'nav [title="{tab}"]').click()


def button(page, name):
    return page.locator("main, dialog").get_by_role("button", name=name, exact=True)


def click(page, name):
    button(page, name).click()


def snapshot(page):
    return page.evaluate("async()=>{await writeQueue;return readNetwork()}")


def enable_policy(page, consecutive=None):
    nav(page, 1, "Labor costs")
    click(page, "Configure work limits")
    page.locator("[name=enabled]").check()
    if consecutive is not None:
        page.fill("[name=consecutive]", str(consecutive))
    click(page, "Save policy")
    expect(page.get_by_text("Policy 1 · 600 min rest", exact=False)).to_be_visible()


def seed_eight_hours(page, actual=False):
    page.evaluate("""([i,actual])=>{
      D.s.push({i,u:0,a:420,b:900})
      if(actual)D.events.push({i,u:0,t:420,type:'Clock in'},{i,u:0,t:900,type:'Clock out'})
      persist('Synthetic eight-hour assignment')
    }""", [RN, actual])


def combined_pickup(page):
    open_app(page)
    fresh = snapshot(page)
    SCHEMA.validate(fresh)
    assert "workPolicy" not in fresh["sites"][0]
    enable_policy(page)
    seed_eight_hours(page, actual=True)

    nav(page, 4, "My requests", RN)
    page.evaluate("requestForm(date,1,900,1140,true)")
    click(page, "Submit request")
    expect(page.get_by_text("240 min require manager approval", exact=True)).to_be_visible()
    assert page.locator("main").get_by_text("Estimated change", exact=False).count() == 0

    nav(page, 0, "Approvals")
    expect(button(page, "Approve")).to_be_disabled()
    expect(page.get_by_text("Routed to Nurse Manager", exact=False)).to_be_visible()
    assert snapshot(page)["sites"][0]["requests"][0]["status"] == "Pending"

    nav(page, 1, "Approvals")
    click(page, "Approve")
    expect(page.locator("dialog").get_by_text("8 h → 12 h", exact=False)).to_be_visible()
    expect(page.locator("dialog").get_by_text("Estimated change in weekly labor cost", exact=False)).to_be_visible()
    page.fill("[name=workReason]", "Synthetic exception for a four-hour vacancy")
    click(page, "Confirm")
    expect(page.get_by_text("Work-limit exception · Policy 1", exact=False)).to_be_visible()
    data = snapshot(page)
    SCHEMA.validate(data)
    site = data["sites"][0]
    request = site["requests"][0]
    assert request["status"] == "Approved"
    assert request["workApproval"]["items"] == [
        dict(employeeId=site["staff"][RN]["id"], d=DAY, period="day", before=480, after=720, limit=480, minutes=240)
    ]
    pickup = next(s for s in site["d"][DAY]["s"] if s.get("requestId") == request["id"])
    assert pickup["workApproval"] == request["workApproval"]
    page.reload()
    page.wait_for_selector("main h1")
    assert snapshot(page)["sites"][0]["requests"][0]["workApproval"] == request["workApproval"]


def rest_boundaries_and_rotation(page):
    open_app(page)
    enable_policy(page)
    page.evaluate("""i=>{
      D.s.push({i,u:0,a:840,b:1320})
      persist('Synthetic prior shift ending at 22:00')
    }""", RN)
    page.evaluate("([d,i])=>{date=d;go(0);edit(-1,1,479,719,i)}", [NEXT, RN])
    click(page, "Save shift")
    expect(page.locator("#err")).to_contain_text("599 min rest. Minimum 600 min.")
    page.fill("[name=a]", "08:00")
    page.fill("[name=b]", "12:00")
    click(page, "Save shift")
    expect(page.locator("dialog")).not_to_be_visible()
    saved = snapshot(page)["sites"][0]["d"][NEXT]["s"]
    assert any(s["i"] == RN and s["a"] == 480 and s["b"] == 720 for s in saved)
    # Moving the earlier shift later must also check rest before a subsequent commitment.
    assert page.evaluate("""i=>{
      const d=plus(date,-1),before=readDay(d).s.find(x=>x.i===i)
      return assessShift(d,{...before,b:1321},before).blocks.some(x=>x.includes('599 min rest'))
    }""", RN)

    page.evaluate("""i=>{
      const target=readDay(date)
      target.s=target.s.filter(x=>x.i!==i)
      db.rotations=[{id:uuid(),owner:db.staff[i].id,unitId:db.units[1].id,
        anchor:monday(date),cycle:1,week:1,days:[1],a:479,b:719}]
      persist('Synthetic 07:59 recurring shift')
    }""", RN)
    nav(page, 1, "Six-week calendar")
    click(page, "Review rotation draft")
    first = page.locator("dialog details").filter(has_text="Dec 15, 2026")
    first.locator("summary").click()
    expect(first.get_by_text("599 min rest", exact=False)).to_be_visible()
    assert page.evaluate("!rotationPlan(dates()).find(row=>row.d===date).roster.some(x=>x.i===244)")


def duty_limits_and_overrun(page):
    open_app(page)
    enable_policy(page, consecutive=2)
    page.evaluate("""i=>{
      db.workPolicy.continuous=720
      D.s.push({i,u:0,a:420,b:900})
      D.events.push({i,u:0,t:420,type:'Clock in'})
      const next=db.d[plus(date,1)]??=sample(plus(date,1))
      next.s.push({i,u:1,a:420,b:660})
      persist('Synthetic duty and next assignment')
    }""", RN)
    assert page.evaluate("""i=>assessShift(date,{i,u:1,a:900,b:1141}).blocks
      .some(x=>x.includes('continuous duty'))""", RN)
    assert page.evaluate("""i=>assessShift(plus(date,2),{i,u:1,a:420,b:660}).blocks
      .some(x=>x.includes('consecutive staffing dates'))""", RN)
    nav(page, 4, "Time clock", RN)
    page.fill("#punch", "23:00")
    click(page, "Clock out")
    expect(page.get_by_text("23:00 · Clock out", exact=False)).to_be_visible()
    nav(page, 1, "Labor costs")
    expect(page.get_by_text("480 min rest", exact=False)).to_be_visible()
    data = snapshot(page)
    SCHEMA.validate(data)
    assert any(e["i"] == RN and e["type"] == "Clock out" and e["t"] == 1380
               for e in data["sites"][0]["d"][DAY]["events"])


def staffing_exception(page):
    open_app(page)
    enable_policy(page)
    seed_eight_hours(page)
    nav(page, 0, "Staffing requests")
    click(page, "Request RN")
    page.fill("[name=a]", "15:00")
    page.fill("[name=b]", "19:00")
    click(page, "Submit staffing request")
    click(page, "Choose nurse")
    page.select_option('[name="i"]', str(RN))
    expect(button(page, "Send offer")).to_be_disabled()
    page.keyboard.press("Escape")
    nav(page, 1, "Staffing requests")
    click(page, "Choose nurse")
    page.select_option('[name="i"]', str(RN))
    page.fill("[name=workReason]", "Synthetic operational exception")
    click(page, "Send offer")
    expect(page.get_by_text("Work-limit exception · Policy 1", exact=False)).to_be_visible()

    # A renewed rule version requires a new approval before staff consent.
    nav(page, 1, "Labor costs")
    click(page, "Configure work limits")
    click(page, "Save policy")
    expect(page.get_by_text("Policy 2 · 600 min rest", exact=False)).to_be_visible()
    nav(page, 4, "Staffing requests", RN)
    click(page, "Accept offer")
    expect(page.locator("dialog").get_by_text("Work-limit approval has changed", exact=False)).to_be_visible()
    assert snapshot(page)["sites"][0]["staffing"][0]["state"] == "Offered"


def swap_and_float(page):
    open_app(page)
    enable_policy(page)
    page.evaluate("""i=>{
      D.s.push({i,u:0,a:420,b:660},{i,u:1,a:660,b:900},{i:i+1,u:1,a:660,b:1140})
      persist('Synthetic shifts for a longer swap')
    }""", RN)
    nav(page, 4, "Leave & swaps", RN)
    click(page, "Swap a shift")
    page.select_option("[name=own]", "1")
    partner = page.evaluate("""i=>[...document.querySelector('[name=target]').options]
      .find(o=>o.text.startsWith(db.staff[i+1].n+' · Stepdown · 11:00')).value""", RN)
    page.select_option("[name=target]", partner)
    click(page, "Propose swap")
    expect(page.get_by_text("Awaiting consent", exact=True)).to_be_visible()
    nav(page, 4, "Leave & swaps", RN + 1)
    click(page, "Accept")
    expect(page.get_by_text("Pending", exact=True)).to_be_visible()
    nav(page, 1, "Leave & swaps")
    click(page, "Approve")
    expect(page.locator("dialog").get_by_text("240 min require manager approval")).to_be_visible()
    page.fill("[name=workReason]", "Synthetic shift exchange")
    click(page, "Approve exception and swap")
    expect(page.get_by_text("Work-limit exception · Policy 1", exact=False)).to_be_visible()
    data = snapshot(page)
    SCHEMA.validate(data)
    h = data["sites"][0]
    assert h["workforce"][0]["workApproval"]["items"][0]["minutes"] == 240
    assert any(s["i"] == RN and s["a"] == 660 and s["b"] == 1140 for s in h["d"][DAY]["s"])

    nav(page, 0, "Schedule")
    page.evaluate("edit(-1,0,660,900,13)")
    click(page, "Save shift")
    expect(page.locator("dialog")).not_to_be_visible()
    page.evaluate("floatForm()")
    page.locator("dialog input[type=checkbox]").check()
    click(page, "Confirm float")
    expect(page.locator("dialog")).not_to_be_visible()
    assert page.evaluate("D.s.some(s=>s.i===0&&s.u===8&&s.a===660&&s.b===675)")


SCHEMA.validate(json.loads(Path("docs/example.json").read_text()))
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for case in [combined_pickup, rest_boundaries_and_rotation, duty_limits_and_overrun, staffing_exception, swap_and_float]:
        with browser.new_context(timezone_id="UTC") as context:
            errors = []
            context.on("weberror", lambda error: errors.append(str(error.error)))
            page = context.new_page()
            case(page)
            assert not errors, errors
            print(case.__name__, "passed", flush=True)
