"""Verify hospital policy settings affect workflows and persist per hospital."""
import json
from pathlib import Path
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright

SCHEMA = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)


def open_tab(page, name):
    page.locator(f'nav [title="{name}"]').click()


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def save_dialog(page, name):
    button(page, name).click()
    expect(page.locator("dialog")).not_to_be_visible()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.set_default_timeout(12000)
    page.goto(sys.argv[1])
    page.wait_for_selector("main h1")
    open_tab(page, "Hospital policies")

    button(page, "Edit scheduling").click()
    page.get_by_label("Default float travel per direction (minutes)").fill("22")
    page.get_by_label("Default roster response (hours)").fill("18")
    page.get_by_label("Staffing week starts").select_option("0")
    page.get_by_label("Report day shift ends").fill("17:30")
    save_dialog(page, "Save scheduling policy")
    expect(page.get_by_text("22 min default travel", exact=False)).to_be_visible()
    assert page.evaluate("weekStartDay('2026-12-14')") == "2026-12-13"
    assert page.evaluate("[floatTravelDefault(),noticeHours()]") == [22,18]
    assert page.evaluate("operationsReport(date,0,'Day shift').window") == {"a":420,"b":1050}

    button(page, "Edit clinical workload").click()
    page.get_by_label("Workload points per RN").fill("4")
    page.get_by_label("Base points per patient").fill("2")
    page.get_by_label("Additional points per high-acuity patient").fill("3")
    save_dialog(page, "Save clinical policy")
    assert page.evaluate("""()=>{
      D.acu[0]=[2,1,0,900]
      return [rawRequired(0,899,D),rawRequired(0,900,D),volume(scored(D,0,899))]
    }""") == [2,1,7]

    button(page, "Edit relief and meals").click()
    page.locator("dialog [name=duration0]").fill("20")
    save_dialog(page, "Save break policy")
    assert page.evaluate("hospitalPolicy('breaks')[0].duration") == 20

    button(page, "Edit pay rules").click()
    page.get_by_label("Weekly premium starts after (minutes)").fill("60")
    page.get_by_label("Premium above base pay (%)").fill("75")
    page.get_by_label("Pay recorded travel").uncheck()
    page.get_by_label("Meal treatment").select_option("paid")
    save_dialog(page, "Save payroll policy")
    result=page.evaluate("""()=>{
      const date='2026-12-13', day=readDay(date)
      day.events=[[420,0,'Clock in'],[450,8,'Transfer'],[465,1,'Transfer'],
        [495,1,'Start meal'],[510,1,'End meal'],[525,1,'Clock out']]
        .map(([t,u,type],k)=>({id:'policy-punch-'+k,i:0,u,t,type}))
      const ledger=payrollLedger(day,0)
      return [ledger.elapsed,ledger.paid,payrollPremium(),payableLines(ledger,date)
        .map(l=>[l.code,l.minutes,l.premiumMinutes])]
    }""")
    assert result == [105,90,0.75,[["BASE",30,0],["BASE",45,0],["PAID_MEAL",15,0],["OT_PREMIUM",0,30]]]

    button(page, "Edit incident routing").click()
    page.get_by_label("Urgent response (minutes)").fill("9")
    page.get_by_label("Urgent owner").select_option("1")
    save_dialog(page, "Save incident policy")
    open_tab(page, "Incidents")
    button(page, "Report exception").click()
    page.locator("dialog [name=severity]").select_option("Urgent")
    page.locator("dialog [name=note]").fill("Synthetic escalation policy test")
    save_dialog(page, "Open exception")
    snapshot=page.evaluate("async()=>{await writeQueue;return readNetwork()}")
    SCHEMA.validate(snapshot)
    assert snapshot["sites"][0]["hospitalPolicy"]["revision"] == 5
    incident=snapshot["sites"][0]["incidents"][0]
    assert incident["responseMinutes"] == 9 and incident["route"] == [1,3,5]
    assert "hospitalPolicy" not in snapshot["sites"][1]
    page.reload()
    open_tab(page, "Hospital policies")
    expect(page.get_by_text("22 min default travel", exact=False)).to_be_visible()

    page.select_option("#persona","5")
    open_tab(page, "Hospital policies")
    expect(button(page,"Edit pay rules")).to_have_count(0)
    browser.close()
    print("Hospital policy configuration passed")
