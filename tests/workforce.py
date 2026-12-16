"""Release 3.10 browser evidence for late leave, swaps, eligibility and simultaneous decisions."""

import json
from pathlib import Path
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1]
VALIDATOR = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)


def open_app(page):
    page.goto(URL)
    page.wait_for_selector("main h1")


def button(page, name):
    return page.locator("main, dialog").get_by_role("button", name=name, exact=True)


def board(page, role, employee=None):
    page.select_option("#persona", str(role))
    if employee is not None:
        page.select_option('[aria-label="Demo employee"]', str(employee))
    page.locator('nav [title="Leave & swaps"]').click()


def card(page, title):
    return page.locator("main .list").filter(has=page.get_by_text(title, exact=True))


def save(page):
    return page.evaluate("async()=>{await writeQueue;return await readNetwork()}")


def propose(page, employee=1, other=2, date=None):
    board(page, 4, employee)
    button(page, "Swap a shift").click()
    if date:
        page.fill("[name=other]", date)
        page.locator("[name=other]").dispatch_event("change")
    target = page.evaluate(
        """other => [...document.querySelector('[name=target]').options]
           .find(o=>o.text.startsWith(db.staff[other].n+' · ')).value""",
        other,
    )
    page.select_option("[name=target]", target)
    button(page, "Propose swap").click()
    expect(page.get_by_text("Awaiting consent", exact=True).first).to_be_visible()


def time_off(page, employee, kind, start, end, first=None, last=None):
    board(page, 4, employee)
    button(page, "Availability or leave").click()
    page.select_option("[name=kind]", kind)
    if first:
        page.fill("[name=d]", first)
    if last:
        page.fill("[name=last]", last)
    page.fill("[name=a]", start)
    page.fill("[name=b]", end)
    button(page, "Submit").click()
    expect(page.locator("dialog")).not_to_be_visible()


def late_leave(page, context):
    open_app(page)
    fresh = save(page)
    VALIDATOR.validate(fresh)
    assert "workforce" not in fresh["sites"][0]
    staffing_date = page.evaluate("date")
    original = {s["id"]: s["employeeId"] for s in fresh["sites"][0]["d"][staffing_date]["s"]}
    propose(page)
    board(page, 4, 2)
    button(page, "Accept").click()
    expect(card(page, "James Wilson · Swap").get_by_text("Pending", exact=True)).to_be_visible()

    stale = context.new_page()
    open_app(stale)
    board(stale, 1)
    time_off(page, 1, "Sick leave", "08:00", "09:00")
    board(page, 1)
    card(page, "James Wilson · Sick leave").get_by_role("button", name="Approve").click()
    expect(page.locator("dialog").get_by_text("1 RN short · 60 RN-min")).to_be_visible()
    button(page, "Confirm leave").click()
    expect(card(page, "James Wilson · Sick leave").get_by_text("Approved", exact=True)).to_be_visible()

    # The stale tab observed consent before leave approval. Its write must lose the revision race.
    card(stale, "James Wilson · Swap").get_by_role("button", name="Approve").click()
    expect(stale.locator("#storageError")).to_be_visible()
    expect(card(stale, "James Wilson · Sick leave").get_by_text("Approved", exact=True)).to_be_visible()
    stale.close()

    card(page, "James Wilson · Swap").get_by_role("button", name="Approve").click()
    expect(card(page, "James Wilson · Swap").get_by_text("Blocked", exact=True)).to_be_visible()
    payload = save(page)
    VALIDATOR.validate(payload)
    site = payload["sites"][0]
    assert original == {s["id"]: s["employeeId"] for s in site["d"][staffing_date]["s"]}
    leave, swap = site["workforce"]
    assert leave["state"] == "Approved"
    assert [h["state"] for h in swap["history"]] == ["Awaiting consent", "Pending", "Blocked"]
    assert "Approved leave" in swap["history"][-1]["detail"]

    page.reload()
    page.wait_for_selector("main h1")
    board(page, 0)
    expect(card(page, "James Wilson · Leave").get_by_text("1 RN short · 60 RN-min")).to_be_visible()
    assert page.get_by_text("Sick leave", exact=False).count() == 0
    assert page.evaluate("gaps(0).some(g=>g.a===480&&g.b===540&&g.n===1)")
    assert page.evaluate("candidate({u:0,d:date,a:480,b:540},1,15).error.includes('Approved leave')")
    assert page.evaluate("teamAt(0,479).some(x=>x.id===db.staff[1].id)&&!teamAt(0,480).some(x=>x.id===db.staff[1].id)")
    assert page.evaluate("demandTimeline().some(x=>x.a===480&&x.b===540&&x.cells[0].have===4)")
    page.set_viewport_size({"width": 375, "height": 820})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    card(page, "James Wilson · Leave").get_by_role("button", name="Request RN").click()
    button(page, "Submit staffing request").click()
    assert page.evaluate("jobs()[0].u===0&&jobs()[0].a===480&&jobs()[0].b===540")


def successful_and_stale_exchange(page):
    open_app(page)
    first_date, next_date = page.evaluate("""()=>{
      if(monday(date)!==monday(plus(date,1)))date=plus(date,1)
      day()
      const tomorrow=plus(date,1),target=db.d[tomorrow]??=sample(tomorrow)
      D.s=D.s.filter(s=>s.i!==2)
      target.s=target.s.filter(s=>s.i!==1)
      persist('Synthetic nonoverlapping assignments')
      return [date,tomorrow]
    }""")
    propose(page, date=next_date)
    board(page, 4, 2)
    button(page, "Accept").click()
    board(page, 1)
    button(page, "Approve").click()
    expect(card(page, "James Wilson · Swap").get_by_text("Approved", exact=True)).to_be_visible()
    data = save(page)
    VALIDATOR.validate(data)
    site = data["sites"][0]
    slots = site["workforce"][0]["slots"]
    for i, slot in enumerate(slots):
        segments = site["d"][slot["d"]]["s"]
        assert not any(s["id"] == slot["segment"] for s in segments)
        assert any(
            (s["employeeId"], s["unitId"], s["a"], s["b"])
            == (slots[1-i]["owner"], slot["unitId"], slot["a"], slot["b"])
            for s in segments
        )
    page.reload()
    page.wait_for_selector("main h1")
    assert page.evaluate("workforce()[0].state") == "Approved"

    page.evaluate("d=>{date=d;render()}", first_date)
    propose(page, employee=2, other=3)
    board(page, 4, 3)
    button(page, "Accept").click()
    expect(card(page, "Aisha Patel · Swap").get_by_text("Pending", exact=True)).to_be_visible()
    page.evaluate("""()=>{
      const {segment}=workforce()[0].slots[0]
      D.s.find(s=>s.id===segment).id=uuid()
      persist('Synthetic roster revision')
    }""")
    board(page, 1)
    card(page, "Aisha Patel · Swap").get_by_role("button", name="Approve").click()
    expect(card(page, "Aisha Patel · Swap").get_by_text("Blocked", exact=True)).to_be_visible()
    assert page.evaluate("workforce()[0].history.at(-1).detail.includes('assignment changed')")


def availability_and_overtime(page):
    open_app(page)
    time_off(page, 1, "Unavailable", "08:00", "09:00")
    assert page.evaluate("count(0,480)===5&&workforceConflict(db.staff[1].id,date,480,540).includes('unavailability')")
    assert page.evaluate("!workforceConflict(db.staff[1].id,date,540,541)")
    button(page, "Withdraw").click()
    expect(card(page, "James Wilson · Unavailable").get_by_text("Withdrawn", exact=True)).to_be_visible()
    time_off(page, 1, "Preferred", "08:00", "09:00")
    assert page.evaluate("preferredMinutes(db.staff[1].id,date,510,570)") == 30
    assert page.evaluate("!workforceConflict(db.staff[1].id,date,480,540)")

    # A 12-hour shift for a 4-hour shift puts the recipient from 36 to 44 hours.
    reason = page.evaluate("""()=>{
      const start=monday(date)
      let remaining=5
      for(let k=0;k<7;k++){
        const d=plus(start,k),day=db.d[d]??=sample(d)
        day.s=day.s.filter(s=>s.i!==1&&s.i!==2)
        if(d!==date&&remaining>0){
          day.s.push({i:2,u:0,a:420,b:804})
          remaining--
        }
      }
      const x={i:1,u:0,a:420,b:1140,id:uuid()},y={i:2,u:0,a:420,b:660,id:uuid()}
      D.s.push(x,y)
      const slots=[x,y].map(s=>({segment:s.id,owner:db.staff[s.i].id,unitId:db.units[0].id,d:date,a:s.a,b:s.b}))
      return tradeReview({slots}).error
    }""")
    assert "weekly overtime for Aisha Patel" in reason


def overnight_and_relief(page):
    open_app(page)
    dates = page.evaluate("""()=>{
      const first=plus(date,1),last=plus(date,2)
      for(const d of [first,last]){
        const day=db.d[d]??=sample(d)
        day.s.push({i:1,u:0,a:1140,b:1860})
      }
      return [first,last]
    }""")
    first, last = dates
    time_off(page, 1, "PTO", "23:00", "10:00", first, last)
    board(page, 1)
    button(page, "Approve").click()
    button(page, "Confirm leave").click()
    expect(page.get_by_text("Approved", exact=True).first).to_be_visible()
    page.fill('[aria-label="Schedule date"]', last)
    page.locator('[aria-label="Schedule date"]').dispatch_event("change")
    assert page.evaluate("""([first,last])=>{
      const owner=db.staff[1].id
      const firstDay=readDay(first),lastDay=readDay(last)
      const roster=coverageRoster(firstDay)
      return roster.some(s=>s.i===1&&s.a===1140&&s.b===1380)&&
        !roster.some(s=>s.i===1&&s.a===1380)&&
        !workforceConflict(owner,first,1379,1380)&&
        workforceConflict(owner,first,1380,1381)&&
        workforceConflict(owner,last,599,600)&&
        !workforceConflict(owner,last,600,601)&&
        reliefAvailability({owner:db.staff[2].id,relief:owner,a:480,b:500}).includes('Approved leave')&&
        coverageRoster(lastDay).some(s=>s.i===1&&s.a===1140&&s.b===1860)
    }""", dates)


def competing_pickups(page, context):
    open_app(page)
    for employee in [12, 13]:
        page.select_option("#persona", "4")
        page.select_option('[aria-label="Demo employee"]', str(employee))
        page.evaluate("requestForm(date,1,660,675,true)")
        button(page, "Submit request").click()
        expect(page.get_by_text("1 pending", exact=True).first).to_be_visible()
    save(page)
    competitor = context.new_page()
    open_app(competitor)
    for view in [page, competitor]:
        view.select_option("#persona", "1")
        view.locator('nav [title="Approvals"]').click()
    button(page, "Approve").first.click()
    button(competitor, "Approve").last.click()
    button(page, "Confirm").click()
    expect(page.get_by_text("This opening has been filled.", exact=False)).to_be_visible()
    button(competitor, "Confirm").click()
    expect(competitor.locator("#storageError")).to_be_visible()
    expect(competitor.get_by_text("This opening has been filled.", exact=False)).to_be_visible()
    site = save(competitor)["sites"][0]
    statuses = [r["status"] for r in site["requests"]]
    assert statuses.count("Approved") == statuses.count("Declined") == 1
    assert sum("requestId" in s for day in site["d"].values() for s in day["s"]) == 1


VALIDATOR.validate(json.loads(Path("docs/example.json").read_text()))
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for test in [late_leave, successful_and_stale_exchange, availability_and_overtime, overnight_and_relief, competing_pickups]:
        with browser.new_context() as context:
            page = context.new_page()
            page.set_default_timeout(8000)
            errors = []
            context.on("weberror", lambda error: errors.append(str(error.error)))
            if test in (late_leave, competing_pickups):
                test(page, context)
            else:
                test(page)
            assert not errors, errors
            print(test.__name__, "passed", flush=True)
