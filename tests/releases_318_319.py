"""Synthetic browser acceptance for payroll allocation and operational reporting."""
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright

URL = sys.argv[1]
TODAY = "2026-12-14"
NOW = datetime(2026, 12, 14, 20, tzinfo=timezone.utc)
SCHEMA = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)


def nav(page, role, name):
    page.select_option("#persona", str(role))
    page.locator(f'nav [title="{name}"]').click()


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def snapshot(page):
    raw = page.evaluate("async()=>{await writeQueue;return readNetwork()}")
    SCHEMA.validate(raw)
    return raw


def payroll(page):
    # T14.1: a recorded tour with 240 direct, 15 travel, 435 direct, and a relieved 30-minute meal.
    page.evaluate("""()=>{
      D.s=D.s.filter(x=>x.i!==0)
      const second={i:0,u:1,a:675,b:1140}
      D.s.push({i:0,u:0,a:420,b:660},{i:0,u:8,a:660,b:675},second)
      D.events.push(...[[420,0,'Clock in'],[660,8,'Transfer'],[675,1,'Transfer'],
        [900,1,'Start meal'],[930,1,'End meal'],[1140,1,'Clock out']]
        .map(([t,u,type])=>({i:0,u,t,type})))
      D.breaks=[{...newBreak(second,'Meal',900,30),status:'Completed',relief:db.staff[12].id,stop:930}]
      persist('Synthetic payroll tour')
    }""")
    nav(page, 0, "Payroll reconciliation")
    expect(page.get_by_text("720 scheduled · 720 elapsed · 675 direct by attendance · 690 payable minutes")).to_be_visible()
    button(page, "Review and approve").click()
    page.get_by_label("Reconciliation note").fill("Compared recorded travel and meal handback")
    button(page, "Approve batch").click()
    expect(page.get_by_text("Accepted 0 min · Rejected 0 min · Pending 690 min")).to_be_visible()
    with page.expect_download() as downloaded:
        button(page, "Download pending CSV").click()
    rows = list(csv.DictReader(downloaded.value.path().open()))
    assert [(r["Paying cost center"], r["Hours"]) for r in rows] == [
        ("1001", "4.00"), ("H1-TRAVEL", "0.25"), ("1002", "7.25")
    ]
    assert len({r["Line ID"] for r in rows}) == 3

    # T14.2: accept the surrounding lines, then correct and re-export only the rejection.
    button(page, "Accept line").first.click()
    page.wait_for_function("!failed && db.payrollBatches[0].lines[0].attempts.length===2")
    button(page, "Reject line").first.click()
    page.get_by_label("Rejection reason").fill("Travel allocation requires correction")
    page.locator("dialog").get_by_role("button", name="Reject line", exact=True).click()
    expect(button(page, "Accept line")).to_have_count(1)
    button(page, "Accept line").click()
    expect(page.get_by_text("Accepted 675 min · Rejected 15 min · Pending 0 min")).to_be_visible()
    button(page, "Correct rejected line").click()
    page.get_by_label("Paying cost center").select_option("1003")
    page.get_by_label("Correction reason").fill("Verified alternate center for travel")
    button(page, "Queue corrected line").click()
    expect(page.get_by_text("Accepted 675 min · Rejected 0 min · Pending 15 min")).to_be_visible()
    with page.expect_download() as downloaded:
        button(page, "Download pending CSV").click()
    corrected = list(csv.DictReader(downloaded.value.path().open()))
    assert len(corrected) == 1 and corrected[0]["Revision"] == "2" and corrected[0]["Hours"] == "0.25"
    button(page, "Accept line").click()
    expect(page.get_by_text("Accepted 690 min · Rejected 0 min · Pending 0 min")).to_be_visible()
    lines = snapshot(page)["sites"][0]["payrollBatches"][0]["lines"]
    assert [len(line["attempts"]) for line in lines] == [2, 4, 2]
    assert all(line["attempts"][-1]["state"] == "Accepted" for line in lines)
    expect(button(page, "Review and approve")).to_have_count(0)

    button(page, "Reallocate accepted line").first.click()
    page.get_by_label("New paying cost center").select_option("1003")
    page.get_by_label("Correction reason").fill("Approved allocation correction after close")
    button(page, "Queue reallocation").click()
    button(page, "Acknowledge correction").click()
    expect(page.get_by_text("Linked reallocation · Accepted 0 min · Rejected 0 min · Pending 0 min")).to_be_visible()
    batches = snapshot(page)["sites"][0]["payrollBatches"]
    assert batches[0]["lines"] == lines
    assert [line["minutes"] for line in batches[1]["lines"]] == [-240, 240]
    assert sum(line["minutes"] for batch in batches for line in batch["lines"]) == 690
    page.reload()
    nav(page, 0, "Payroll reconciliation")
    expect(page.get_by_text("Accepted 690 min · Rejected 0 min · Pending 0 min", exact=True)).to_be_visible()


def reports(page):
    page.evaluate("""()=>{
      D.acu[0]=[0,0,0,900]
      const u=db.units[0]
      u.staffingPolicy={ratio:0,reviewMinutes:720,mix:{}}
      db.acuityReviews=[{id:uuid(),unitId:u.id,d:date,a:420,validMinutes:720,
        floor:0,actor:identity(role),reason:'Verified zero census',at:new Date().toISOString()}]
      persist('Synthetic verified zero demand')
    }""")
    nav(page, 1, "Operations reports")
    page.get_by_label("Report unit").select_option("0")
    expect(page.get_by_text(re.compile("^Demand met:.*verified zero demand"))).to_be_visible()
    assert page.get_by_text(re.compile(r"720 verified and 0 unverified")).count() == 1
    button(page, "Save as-known snapshot").click()
    expect(button(page, "Save as-known snapshot")).to_have_count(0)
    with page.expect_download() as exported:
        button(page, "Download aggregate CSV").click()
    row = next(csv.DictReader(exported.value.path().open()))
    assert row["Required RN-min"] == "0" and row["Covered RN-min"] == "0"
    assert row["Worked minutes"] == "240"
    assert "Employee ID" not in row and "Patient ID" not in row

    page.evaluate("""()=>{
      D.acu[0]=[0,0,5,900]
      persist('Synthetic binding floor')
    }""")
    expect(page.get_by_text(re.compile("^Demand met:.*verified zero demand"))).to_be_visible()
    page.get_by_label("Report history").select_option("")
    expect(page.get_by_text(re.compile("Demand met: 0.0%"))).to_be_visible()
    button(page, "Request staffing adjustment").click()
    page.get_by_label("Requested RN count").fill("4")
    page.get_by_label("Reviewer note").fill("Synthetic request below the binding floor")
    button(page, "Record adjustment").click()
    expect(page.get_by_text("Telemetry · Binding staffing requirement is 5 RNs")).to_be_visible()
    assert page.evaluate("required(0,480,D)") == 5
    record = snapshot(page)["sites"][0]["demandAdjustments"][0]
    assert record["requested"] == 4 and record["floor"] == 5 and not record["approved"]
    assert record["actor"].endswith("Nurse Manager") and record["at"]

    button(page, "Request staffing adjustment").click()
    page.get_by_label("Starts").fill("09:00")
    page.get_by_label("Expires").fill("10:00")
    page.get_by_label("Requested RN count").fill("6")
    page.get_by_label("Reviewer note").fill("Synthetic short increase")
    button(page, "Record adjustment").click()
    expect(page.get_by_text("Telemetry · Manager approved")).to_be_visible()
    assert page.evaluate("[539,540,599,600].map(t=>required(0,t,D))") == [5, 6, 6, 5]
    page.get_by_label("Report unit").select_option("1")
    expect(page.get_by_text(re.compile("Unavailable · demand unverified"))).to_be_visible()
    page.reload()
    nav(page, 1, "Operations reports")
    expect(page.get_by_text("Telemetry · Binding staffing requirement is 5 RNs")).to_be_visible()
    state = snapshot(page)
    assert len(state["sites"][0]["operationsReports"]) == 1


def premium_and_pickup(page):
    page.evaluate("""()=>{
      D.events.push({i:1,u:0,t:540,type:'Clock in'})
      persist('Synthetic missing clock-out')
    }""")
    nav(page,1,"Payroll reconciliation")
    page.get_by_label("Payroll employee").select_option("1")
    expect(button(page,"Review and approve")).to_have_count(0)
    button(page,"Record missing clock-out").click()
    page.get_by_label("Clock-out time").fill("10:30")
    page.get_by_label("Correction reason").fill("Compared synthetic end of duty")
    button(page,"Save missing clock-out").click()
    expect(button(page,"Review and approve")).to_be_visible()
    added=snapshot(page)["sites"][0]["d"][TODAY]["events"][-1]
    assert added["type"]=="Clock out" and added["t"]==630 and "Nurse Manager" in added["correction"]["actor"]

    # Premium units across two worked units never add a second set of base minutes.
    assert page.evaluate("""()=>{
      const i=0, d='2026-12-17'
      for(const prior of ['2026-12-14','2026-12-15','2026-12-16']){
        const day=readDay(prior)
        db.d[prior]=day
        day.events=[{i,u:0,t:420,type:'Clock in'},{i,u:0,t:1200,type:'Clock out'}]
      }
      const day=readDay(d)
      day.events=[[420,0,'Clock in'],[450,1,'Transfer'],[540,1,'Clock out']]
        .map(([t,u,type],k)=>({i,t,u,type,id:'premium-punch-'+k}))
      return payableLines(payrollLedger(day,i),d).map(l=>[l.code,l.minutes,l.premiumMinutes])
    }""") == [["BASE",30,0],["BASE",90,0],["OT_PREMIUM",0,60]]

    page.evaluate("""()=>{
      const d='2026-12-18', day=readDay(d)
      db.d[d]=day
      day.s=[{i:0,u:0,a:420,b:660},{i:1,u:0,a:420,b:1140}]
      day.acu[0]=[0,0,1,1140]
      persist('Synthetic overnight opening')
    }""")
    # T11.1 half-open assignment boundaries.
    assert page.evaluate("""()=>[659,660].map(a=>conflicts({
      d:'2026-12-18',employeeId:db.staff[0].id,a,b:720
    }))""") == [True,False]
    # T11.2 uses the same request/approval entry points as the marketplace.
    page.select_option("#persona","4")
    page.evaluate("requestForm('2026-12-18',0,1140,1860,true)")
    page.get_by_label("Start",exact=True).fill("23:00")
    page.get_by_label("End",exact=True).fill("03:00")
    button(page,"Submit request").click()
    nav(page,0,"Approvals")
    button(page,"Approve").click()
    button(page,"Confirm").click()
    assert page.evaluate("""()=>gaps(0,undefined,readDay('2026-12-18'))
      .map(g=>[g.a,g.b,g.n])""") == [[1140,1380,1],[1620,1860,1]]
    assert snapshot(page)["sites"][0]["requests"][0]["status"] == "Approved"


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page(timezone_id="UTC", viewport={"width": 1280, "height": 900})
    page.set_default_timeout(12000)
    page.clock.set_fixed_time(NOW)
    page.goto(URL)
    page.wait_for_selector("main h1")
    payroll(page)
    reports(page)
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    release_snapshot = snapshot(page)
    page.set_viewport_size({"width": 1280, "height": 900})
    premium_and_pickup(page)
    if "--fixture" in sys.argv:
        example_path = Path("docs/example.json")
        fixture = json.loads(example_path.read_text())
        earlier = release_snapshot["sites"][0]
        site = fixture["sites"][0]
        site["d"][TODAY] = earlier["d"][TODAY]
        for key in ("payrollBatches", "demandAdjustments", "operationsReports"):
            site[key] = earlier[key]
        site["acuityReviews"] = sorted(
            [r for r in site.get("acuityReviews", []) if r["d"] != TODAY]+earlier["acuityReviews"],
            key=lambda r: (r["d"], r["a"])
        )
        SCHEMA.validate(fixture)
        example_path.write_text(json.dumps(fixture, indent=2, ensure_ascii=False)+"\n")
    browser.close()
    print("Payroll and operations reporting acceptance passed")
