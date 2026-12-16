"""Release 3.17: exact loss, verified closure, local escalation, and acuity review."""

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1]
NOW = datetime(2026, 12, 14, 12, tzinfo=timezone.utc)
SCHEMA = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)


def open_app(page, running_clock=False):
    if running_clock:
        page.clock.install(time=NOW)
    else:
        page.clock.set_fixed_time(NOW)
    page.goto(URL)
    page.set_default_timeout(12000)
    page.wait_for_selector("main h1")


def nav(page, role, name):
    page.select_option("#persona", str(role))
    page.locator(f'nav [title="{name}"]').click()


def button(page, name):
    return page.locator("main, dialog").get_by_role("button", name=name, exact=True).first


def click(page, name):
    button(page, name).click()


def board_time(page, when, label="Board time"):
    field = page.get_by_role("textbox", name=label, exact=True)
    # Native time inputs do not expose a textbox role in every Chromium version.
    if not field.count():
        field = page.locator(f'[aria-label="{label}"]')
    field.fill(when)
    field.dispatch_event("change")


def stored(page):
    data = page.evaluate("async()=>{await writeQueue;return readNetwork()}")
    SCHEMA.validate(data)
    return data["sites"][0]


def exception(page, urgent=False):
    nav(page, 0, "Incidents")
    click(page, "Report exception")
    if urgent:
        page.select_option("dialog [name=severity]", "Urgent")
    page.fill("dialog [name=note]", "Synthetic unresolved staffing communication")
    click(page, "Open exception")
    expect(page.get_by_role("heading", name="Operational exception · Telemetry")).to_be_visible()


def verified_coverage_and_25_rn_minutes(page):
    open_app(page)
    assert "incidents" not in stored(page)
    page.evaluate("""()=>{
      D.acu[0]=[0,0,2,660]
      persist('Synthetic two-RN demand')
    }""")
    nav(page, 2, "Live coverage")
    board_time(page, "11:00", "Gap history from")
    board_time(page, "11:00")
    click(page, "Track live gap")
    expect(page.get_by_role("heading", name="Live RN shortage · Telemetry")).to_be_visible()
    first = stored(page)["incidents"][0]
    assert first["owner"] == {"role": 2, "name": "Elena Brooks — Charge Nurse"}
    assert [h["recipient"]["role"] for h in first["history"] if h["kind"] == "Delivered"] == [2,3]

    # Retracking the ongoing shortage reuses the case.
    nav(page, 2, "Live coverage")
    board_time(page, "11:05")
    click(page, "Track live gap")
    assert len(stored(page)["incidents"]) == 1
    click(page, "Acknowledge incident")
    expect(page.locator(".badge").get_by_text("Acknowledged", exact=True)).to_be_visible()
    click(page, "Record action")
    page.fill("[name=note]", "Synthetic relief contacted")
    page.fill("[name=estimate]", "11:10")
    click(page, "Record incident action")
    expect(page.locator("dialog")).not_to_be_visible()

    click(page, "Request coverage")
    click(page, "Submit staffing request")
    expect(page.get_by_role("button", name="View linked incident")).to_be_visible()
    click(page, "View linked incident")
    assert stored(page)["staffing"][0]["incidentId"] == first["id"]
    click(page, "Resolve incident")
    expect(page.get_by_text("The live coverage gap is still open", exact=False)).to_be_visible()
    page.keyboard.press("Escape")
    assert stored(page)["incidents"][0]["status"]=="Acknowledged"

    page.evaluate("""()=>{
      for(const [i,t] of [[0,670],[1,675],[2,677]]){
        const id=db.staff[i].id,unit=db.units[0].id
        appendLive(D,id,unit,t,'CheckIn')
        appendLive(D,id,unit,t,'Accept')
      }
      persist('Synthetic actual handoffs')
    }""")
    board_time(page, "11:20")
    click(page, "Resolve incident")
    page.fill("[name=note]", "Confirmed care coverage at the unit")
    page.locator("dialog").get_by_role("button",name="Resolve incident",exact=True).click()
    expect(page.locator(".badge").get_by_text("Resolved",exact=True)).to_be_visible()
    final=stored(page)["incidents"][0]
    assert final["id"]==first["id"] and final["status"]=="Resolved"
    assert final["latestEvidence"]==dict(t=680,need=2,available=3,missing=0,minutes=25)
    assert [e["estimate"] for e in final["history"] if e["kind"]=="Action"]==[670]
    page.reload()
    page.wait_for_selector("main h1")
    nav(page,2,"Incidents")
    expect(page.get_by_text("3 / 2 RNs confirmed · 25 RN-min uncovered through 11:20",exact=True)).to_be_visible()
    assert stored(page)["incidents"][0]["status"]=="Resolved"
    page.set_viewport_size({"width":375,"height":820})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")


def backup_delivery(page):
    open_app(page)
    exception(page)
    first=stored(page)["incidents"][0]
    click(page,"Report delivery failure")
    page.fill("[name=note]","Synthetic primary contact unavailable")
    page.locator("dialog").get_by_role("button",name="Record delivery failure",exact=True).click()
    expect(page.get_by_text("Owner Daniel Reyes",exact=False)).to_be_visible()
    nav(page,3,"Dashboard")
    expect(page.get_by_text("1 open incident · In-app notices",exact=True)).to_be_visible()
    click(page,"Review incidents")
    page.locator("summary").filter(has_text="Incident history").click()
    expect(page.get_by_text("Synthetic primary contact unavailable",exact=False)).to_be_visible()
    incident=stored(page)["incidents"][0]
    assert incident["id"]==first["id"]
    assert [h["kind"] for h in incident["history"]]==["Opened","Delivered","Failed","Escalated","Delivered"]
    assert [h["recipient"]["role"] for h in incident["history"] if h["kind"]=="Delivered"]==[0,3]
    assert incident["status"]=="Open"


def deadline_after_acknowledgment(page):
    open_app(page,running_clock=True)
    exception(page,urgent=True)
    nav(page,2,"Incidents")
    click(page,"Acknowledge incident")
    expect(page.locator(".badge").get_by_text("Acknowledged",exact=True)).to_be_visible()
    first=stored(page)["incidents"][0]
    page.clock.fast_forward(16*60*1000)
    expect(page.get_by_text("Owner Daniel Reyes",exact=False)).to_be_visible()
    second=stored(page)["incidents"][0]
    assert second["id"]==first["id"] and second["status"]=="Open"
    assert [e["kind"] for e in second["history"]][-3:]==["Acknowledged","Escalated","Delivered"]
    assert second["history"][-2]["actor"]=="Deadline monitor"


def stale_acuity_review(page):
    open_app(page)
    nav(page,1,"Staffing safeguards")
    click(page,"Configure unit policy")
    page.fill("[name=reviewMinutes]","60")
    click(page,"Save unit policy")
    click(page,"Verify current acuity")
    page.fill("[name=reason]","Synthetic baseline")
    click(page,"Verify acuity")
    expect(page.get_by_text("Acuity current",exact=True)).to_be_visible()
    board_time(page,"08:00")
    click(page,"Track acuity review")
    expect(page.get_by_role("heading",name="Acuity review · Telemetry")).to_be_visible()
    click(page,"Resolve incident")
    expect(page.get_by_text("Record a new current acuity verification",exact=False)).to_be_visible()
    page.keyboard.press("Escape")
    nav(page,2,"Staffing safeguards")
    click(page,"Verify current acuity")
    page.fill("[name=reason]","Reviewed synthetic workload again")
    click(page,"Verify acuity")
    expect(page.get_by_text("Acuity current",exact=True)).to_be_visible()
    nav(page,2,"Incidents")
    click(page,"Resolve incident")
    page.fill("[name=note]","Current review recorded")
    page.locator("dialog").get_by_role("button",name="Resolve incident",exact=True).click()
    expect(page.locator(".badge").get_by_text("Resolved",exact=True)).to_be_visible()
    r=stored(page)["incidents"][0]
    assert r["initialEvidence"]["acuity"]=="Stale" and r["latestEvidence"]["acuity"]=="Current"
    assert r["latestEvidence"]["reviewId"]!=r["initialEvidence"]["reviewId"]


SCHEMA.validate(json.loads(Path("docs/example.json").read_text()))
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for case in [verified_coverage_and_25_rn_minutes,backup_delivery,deadline_after_acknowledgment,stale_acuity_review]:
        with browser.new_context(timezone_id="UTC") as context:
            page=context.new_page()
            errors=[]
            context.on("weberror",lambda error:errors.append(str(error.error)))
            case(page)
            assert not errors,errors
            print(case.__name__+" passed",flush=True)
