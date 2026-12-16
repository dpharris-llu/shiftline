"""Release 3.16: specialty feasibility, ratio limits and verified acuity protection."""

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


def nav(page, role, tab):
    page.select_option("#persona", str(role))
    page.locator(f'nav [title="{tab}"]').click()


def click(page, name):
    page.locator("main, dialog").get_by_role("button", name=name, exact=True).first.click()


def saved(page):
    return page.evaluate("async()=>{await writeQueue;return readNetwork()}")


def board_time(page, time):
    field=page.locator('[aria-label="Board time"]')
    field.fill(time)
    field.dispatch_event("change")


def configure(page, ratio, monitor=60, first=1, second=1):
    nav(page,1,"Staffing safeguards")
    click(page,"Configure unit policy")
    page.fill("[name=ratio]",str(ratio))
    page.fill("[name=reviewMinutes]",str(monitor))
    page.fill("[name=skill0]",str(first))
    page.fill("[name=skill1]",str(second))
    click(page,"Save unit policy")
    expect(page.get_by_text("Acuity unverified",exact=True)).to_be_visible()


def verify(page, reason):
    click(page,"Verify current acuity")
    page.fill("[name=reason]",reason)
    click(page,"Verify acuity")
    expect(page.get_by_text("Acuity current",exact=True)).to_be_visible()


def full_headcount_stale_and_recovery(page):
    open_app(page)
    SCHEMA.validate(saved(page))
    configure(page,ratio=3)
    page.evaluate("editSpecialties(0)")
    page.get_by_label("Telemetry interpretation",exact=True).check()
    page.get_by_label("Critical care",exact=True).check()
    click(page,"Save specialties")
    expect(page.get_by_text("Specialty competencies · H1-RN001",exact=True)).to_be_visible()
    page.evaluate("""()=>{
      D.s.push({i:14,u:0,a:420,b:1140})
      for(const s of D.s.filter(x=>x.u===0&&x.a===420)){
        appendLive(D,db.staff[s.i].id,db.units[0].id,420,'CheckIn')
        appendLive(D,db.staff[s.i].id,db.units[0].id,420,'Accept')
      }
      persist('Synthetic full RN roster')
    }""")
    assert page.evaluate("required(0,420)===6&&count(0,420)===6")
    assert page.evaluate("!gaps(0).some(x=>x.a===420)")
    assert page.evaluate("plannedSpecialtyGaps(D,0,420,480)") == [
        dict(u=0,skill="Critical care",n=1,a=420,b=480)
    ]
    nav(page,2,"Staffing safeguards")
    verify(page,"Synthetic baseline review")
    assert page.evaluate("acuityStatus(D,0,479).state==='Current'&&acuityStatus(D,0,480).state==='Stale'")
    assert page.evaluate("!invalidLoad([{points:1},{points:1},{points:1}],0)&&invalidLoad([{points:1},{points:1},{points:1},{points:1}],0)")
    assert page.evaluate("""()=>{
      const d=readDay(date)
      return staffingMinimum(d,0,420,2,{census:7,dedicated:1})===3
    }""")

    page.evaluate("acu(0)")
    page.fill("[name=n0]","8")
    page.fill("[name=n1]","0")
    click(page,"Save")
    nav(page,2,"Live coverage")
    board_time(page,"08:00")
    expect(page.get_by_text("Acuity stale",exact=True)).to_be_visible()
    expect(page.get_by_text("Critical care · 1 RN short now",exact=True)).to_be_visible()
    assert page.evaluate("liveUnitAt(D,0,480).confirmed.size===6&&liveUnitAt(D,0,480).short===0")
    assert page.evaluate("rawRequired(0,480)===4&&required(0,480)===6")
    assert page.evaluate("required(0,420,readDay(plus(date,1)))>=6")
    assert page.evaluate("captureRoster(date).issues.some(x=>x.includes('Critical care'))")
    nav(page,3,"Demand forecast")
    page.select_option('[aria-label="Forecast unit"]',"0")
    assert page.evaluate("demandTimeline().some(x=>x.cells[0].health?.state==='Stale'&&x.cells[0].need===6)")
    expect(page.get_by_text("Charge Nurse review needed",exact=False).first).to_be_visible()

    data=saved(page)
    SCHEMA.validate(data)
    review=data["sites"][0]["acuityReviews"][0]
    assert (review["d"],review["a"],review["floor"],review["validMinutes"])==(DAY,420,6,60)
    page.reload()
    page.wait_for_selector("main h1")
    nav(page,2,"Staffing safeguards")
    board_time(page,"08:00")
    expect(page.get_by_text("Acuity stale",exact=True)).to_be_visible()
    expect(page.get_by_text("Last verified floor · 6 RNs",exact=False)).to_be_visible()
    verify(page,"Reassessed the lower synthetic census")
    assert page.evaluate("required(0,480)===4&&required(0,479)===6")
    assert len(saved(page)["sites"][0]["acuityReviews"])==2


def specialty_dispatch_and_source_protection(page):
    open_app(page)
    configure(page,ratio=4,first=0,second=1)
    page.evaluate("editSpecialties(0)")
    page.get_by_label("Critical care",exact=True).check()
    click(page,"Save specialties")
    expect(page.get_by_text("Specialty competencies · H1-RN001",exact=True)).to_be_visible()
    page.evaluate("edit(-1,0,660,900,14)")
    click(page,"Save shift")
    # The baseline is missing even though other qualified RNs could cover the headcount.
    assert page.evaluate("""()=>{
      const r={u:1,d:date,a:675,b:885}
      return candidate(r,0,15).error.includes('no verified acuity baseline')
    }""")
    nav(page,2,"Staffing safeguards")
    verify(page,"Synthetic source unit review")
    assert page.evaluate("""()=>{
      const r={u:1,d:date,a:675,b:885}
      return candidate(r,0,15).error.includes('lose a required specialty')
    }""")
    nav(page,1,"Staffing safeguards")
    page.evaluate("editSpecialties(0)")
    page.get_by_label("Critical care",exact=True).uncheck()
    click(page,"Save specialties")
    expect(page.get_by_text("Specialty competencies · H1-RN001",exact=True)).to_be_visible()
    page.evaluate("editSpecialties(12)")
    page.get_by_label("Critical care",exact=True).check()
    click(page,"Save specialties")
    expect(page.get_by_text("Specialty competencies · H1-RN013",exact=True)).to_be_visible()

    nav(page,0,"Hospital command center")
    tele=page.locator(".commandGrid section").filter(has=page.get_by_role("heading",name="Telemetry",exact=True))
    expect(tele.get_by_text("Specialty gap",exact=True)).to_be_visible()
    tele.get_by_role("button",name="Request specialty RN").click()
    assert page.locator("dialog [name=specialty]").input_value()=="Critical care"
    page.fill("dialog [name=a]","11:00")
    page.fill("dialog [name=b]","15:00")
    click(page,"Submit staffing request")
    click(page,"Choose nurse")
    assert page.locator("dialog [name=i] option").count()==1
    page.select_option("dialog [name=i]","12")
    click(page,"Send offer")
    expect(page.get_by_text("Offered",exact=True)).to_be_visible()
    data=saved(page)
    SCHEMA.validate(data)
    job=data["sites"][0]["staffing"][0]
    assert job["specialty"]=="Critical care" and job["employeeId"]=="H1-RN013"
    page.set_viewport_size({"width":375,"height":820})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")


SCHEMA.validate(json.loads(Path("docs/example.json").read_text()))
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for case in [full_headcount_stale_and_recovery,specialty_dispatch_and_source_protection]:
        with browser.new_context(timezone_id="UTC") as context:
            errors=[]
            context.on("weberror",lambda e:errors.append(str(e.error)))
            page=context.new_page()
            case(page)
            assert not errors,errors
            print(case.__name__+" passed",flush=True)
