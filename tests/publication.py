"""Roster versioning, local acknowledgment, partial call-outs and linked replacement."""

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1]
DAY = "2026-12-14"
NOW = datetime(2026, 12, 14, 12, tzinfo=timezone.utc)
VALIDATE = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)


def open_app(page):
    page.clock.set_fixed_time(NOW)
    page.goto(URL)
    page.set_default_timeout(12000)
    page.wait_for_selector("main h1")


def nav(page, role, name, employee=None):
    page.select_option("#persona", str(role))
    if employee is not None:
        page.select_option('[aria-label="Demo employee"]', str(employee))
    page.locator(f'nav [title="{name}"]').click()


def button(page, label):
    return page.locator("main, dialog").get_by_role("button", name=label, exact=True)


def click(page, label):
    button(page, label).click()


def stored(page):
    return page.evaluate("async()=>{await writeQueue;return readNetwork()}")


def approve(page):
    click(page, "Review draft")
    click(page, "Approve draft")
    expect(button(page, "Publish roster")).to_be_enabled()


def publish(page, hours=24):
    click(page, "Publish roster")
    page.fill("[name=hours]", str(hours))
    if page.locator("[name=plan]").count():
        page.fill("[name=plan]", "Synthetic staffing follow-up for the listed vacancies")
    click(page, "Publish version")
    expect(page.get_by_text("Published roster v", exact=False)).to_be_visible()


def versions_and_acknowledgment(page):
    open_app(page)
    fresh = stored(page)
    VALIDATE.validate(fresh)
    assert "publications" not in fresh["sites"][0]
    nav(page, 1, "Published roster")
    expect(button(page, "Publish roster")).to_be_disabled()
    approve(page)
    publish(page)
    published = stored(page)
    VALIDATE.validate(published)
    first = published["sites"][0]["publications"][0]
    assert first["number"] == 1 and first.get("followUp")

    nav(page, 4, "Published roster", 1)
    expect(page.get_by_text("Telemetry · RN · 07:00–19:00", exact=True)).to_be_visible()
    click(page, "Review changes")
    click(page, "Acknowledge changes")
    expect(page.get_by_role("heading", name="Roster response · Acknowledged")).to_be_visible()

    nav(page, 1, "Schedule")
    page.evaluate("edit(D.s.findIndex(s=>s.i===1&&s.u===0))")
    page.fill("[name=b]", "18:00")
    click(page, "Save shift")
    expect(page.locator("dialog")).not_to_be_visible()

    nav(page, 4, "Published roster", 1)
    expect(page.locator("main section").first.get_by_text("Telemetry · RN · 07:00–19:00", exact=True)).to_be_visible()
    nav(page, 1, "Published roster")
    approve(page)
    publish(page)
    after = stored(page)
    VALIDATE.validate(after)
    newer, old = after["sites"][0]["publications"]
    assert old["snapshot"] == first["snapshot"]
    assert [(s["a"],s["b"]) for s in newer["snapshot"]["segments"] if s["employeeId"]=="H1-RN002"] == [(420,1080)]
    assert [n["employeeId"] for n in newer["notices"]] == ["H1-RN002"]

    nav(page, 4, "Published roster", 1)
    click(page, "Review changes")
    expect(page.get_by_role("heading", name="Changes since version 1")).to_be_visible()
    response = page.locator("main section").filter(has=page.get_by_role("heading", name="Roster response · Viewed"))
    expect(response.get_by_text("Telemetry · RN · 07:00–19:00", exact=True)).to_be_visible()
    expect(response.get_by_text("Telemetry · RN · 07:00–18:00", exact=True)).to_be_visible()
    click(page, "Acknowledge changes")
    expect(page.get_by_role("heading", name="Roster response · Acknowledged")).to_be_visible()
    page.reload()
    page.wait_for_selector("main h1")
    nav(page, 4, "Published roster", 1)
    expect(page.get_by_role("heading", name="Roster response · Acknowledged")).to_be_visible()
    page.select_option('[aria-label="Roster version"]', old["id"])
    expect(page.locator("main section").first.get_by_text("Telemetry · RN · 07:00–19:00", exact=True)).to_be_visible()
    assert page.get_by_text("Aisha Patel", exact=True).count() == 0
    page.set_viewport_size({"width":375,"height":820})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")


def timeout_and_retry(page):
    open_app(page)
    nav(page, 1, "Published roster")
    approve(page)
    publish(page, hours=1)
    page.clock.set_fixed_time(datetime(2026, 12, 14, 14, tzinfo=timezone.utc))
    nav(page, 0, "Dashboard")
    expect(page.get_by_text("overdue roster acknowledgments", exact=False)).to_be_visible()
    click(page, "Review responses")
    james=page.locator("main .list").filter(has=page.get_by_text("James Wilson", exact=True))
    expect(james.get_by_text("Expired", exact=True)).to_be_visible()
    expect(james.get_by_text("Last delivered", exact=False)).to_be_visible()
    james.get_by_role("button", name="Retry acknowledgment").click()
    click(page, "Send reminder")
    expect(james.get_by_text("Delivered", exact=True).first).to_be_visible()
    nav(page, 4, "Published roster", 1)
    click(page, "Review changes")
    click(page, "Decline changes")
    page.fill("[name=reason]", "Synthetic conflicting commitment")
    click(page, "Confirm decline")
    expect(page.get_by_role("heading", name="Roster response · Declined")).to_be_visible()
    data=stored(page)
    VALIDATE.validate(data)
    n=next(n for n in data["sites"][0]["publications"][0]["notices"] if n["employeeId"]=="H1-RN002")
    assert [h["state"] for h in n["history"]] == [
        "Sent","Delivered","Expired","Sent","Delivered","Viewed","Declined"]


def partial_callout_and_replacement(page):
    open_app(page)
    page.evaluate("""()=>{
      D.acu[0][2]=5
      ensureCare(0)[0].rn=db.staff[0].id
      D.events.push({i:0,u:0,t:420,type:'Clock in'})
      persist('Synthetic worked interval setup')
    }""")
    nav(page,4,"Time clock",0)
    page.fill("#punch","15:00")
    click(page,"Clock out")
    expect(page.get_by_text("15:00 · Clock out",exact=False)).to_be_visible()
    nav(page,1,"Published roster")
    approve(page)
    publish(page)
    before=stored(page)["sites"][0]
    planned=before["publications"][0]["snapshot"]
    base_gaps=page.evaluate("gaps(0)")
    nav(page,4,"Call-outs",0)
    click(page,"Report call-out")
    page.fill("[name=a]","15:00")
    page.fill("[name=b]","19:00")
    click(page,"Report and request replacement")
    expect(page.get_by_text("Unavailable 15:00–19:00",exact=False)).to_be_visible()
    held=stored(page)
    VALIDATE.validate(held)
    h=held["sites"][0]
    call=h["callouts"][0]
    job=h["staffing"][0]
    assert (call["publicationId"],call["a"],call["b"])==(before["publications"][0]["id"],900,1140)
    assert (job["calloutId"],job["a"],job["b"],job["state"])==(call["id"],900,1140,"Open")
    assert h["d"][DAY]["s"]==before["d"][DAY]["s"]
    assert h["publications"][0]["snapshot"]==planned
    assert [(e["type"],e["t"]) for e in h["d"][DAY]["events"]]==[("Clock in",420),("Clock out",900)]
    assert page.evaluate("before=>extraVacancies(before,gaps(0))",base_gaps)==[dict(a=900,b=1140,n=1)]
    assert page.evaluate("!teamAt(0,900).some(x=>x.id===db.staff[0].id)&&teamAt(0,899).some(x=>x.id===db.staff[0].id)")
    assert page.evaluate("rosterAt(0,899).people[0].rn===db.staff[0].id&&rosterAt(0,900).people[0].rn===null")
    click(page,"Report call-out")
    page.fill("[name=a]","15:00")
    page.fill("[name=b]","19:00")
    click(page,"Report and request replacement")
    expect(page.locator("#err")).to_contain_text("A call-out already covers")
    page.keyboard.press("Escape")
    assert len(stored(page)["sites"][0]["callouts"])==1

    nav(page,2,"Dashboard")
    expect(page.get_by_text("1 call-outs awaiting replacement",exact=True)).to_be_visible()
    nav(page,0,"Staffing requests")
    click(page,"Choose nurse")
    page.select_option('[name="i"]',"12")
    click(page,"Send offer")
    nav(page,4,"Staffing requests",12)
    click(page,"Decline")
    page.fill("[name=reason]","Synthetic decline")
    click(page,"Confirm")
    nav(page,0,"Staffing requests")
    click(page,"Choose nurse")
    assert page.locator('[name="i"] option[value="12"]').count()==0
    page.select_option('[name="i"]',"13")
    click(page,"Send offer")
    nav(page,4,"Staffing requests",13)
    click(page,"Accept offer")
    assert page.evaluate("count(0,900)")==4
    nav(page,2,"Staffing requests")
    click(page,"Confirm arrival")
    page.fill("[name=t]","15:15")
    page.locator("dialog input[type=checkbox]").check()
    click(page,"Confirm handoff")
    expect(page.get_by_text("Confirmed",exact=True)).to_be_visible()
    assert page.evaluate("count(0,914)===4&&count(0,915)===5")
    final=stored(page)
    VALIDATE.validate(final)
    assert final["sites"][0]["staffing"][0]["calloutId"]==call["id"]
    assert final["sites"][0]["d"][DAY]["events"]==h["d"][DAY]["events"]
    page.reload()
    page.wait_for_selector("main h1")
    nav(page,2,"Call-outs")
    expect(page.get_by_text("Replacement unconfirmed · 15:00–15:15",exact=True)).to_be_visible()
    expect(page.get_by_text("15 min · 1 RN short",exact=False)).to_be_visible()
    assert button(page,"Request remaining replacement").count()==0


def stale_publish(page, context):
    open_app(page)
    nav(page,1,"Published roster")
    approve(page)
    stored(page)
    stale=context.new_page()
    open_app(stale)
    nav(stale,1,"Published roster")
    click(stale,"Publish roster")
    stale.fill("[name=plan]","Synthetic outstanding staffing review")
    nav(page,1,"Schedule")
    page.evaluate("edit(D.s.findIndex(x=>x.u===0&&x.i===1))")
    page.fill("[name=b]","18:00")
    click(page,"Save shift")
    stored(page)
    click(stale,"Publish version")
    expect(stale.locator("#storageError")).to_be_visible()
    assert not stored(stale)["sites"][0].get("publications")
    nav(page,1,"Published roster")
    expect(button(page,"Publish roster")).to_be_disabled()


VALIDATE.validate(json.loads(Path("docs/example.json").read_text()))
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for case in [versions_and_acknowledgment,timeout_and_retry,partial_callout_and_replacement,stale_publish]:
        with browser.new_context(timezone_id="UTC") as context:
            errors=[]
            context.on("weberror",lambda error:errors.append(str(error.error)))
            page=context.new_page()
            if case is stale_publish:
                case(page,context)
            else:
                case(page)
            assert not errors,errors
            print(case.__name__+" passed",flush=True)
