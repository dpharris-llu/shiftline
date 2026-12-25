"""CBA pickup preview, recorded duty, approval-time policy, and decision evidence."""
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright

SCHEMA = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)
SCHEMA.validate(json.loads(Path("docs/example.json").read_text()))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width":1360,"height":900},timezone_id="UTC")
    page.clock.set_fixed_time(datetime(2026,12,14,12,tzinfo=timezone.utc))
    page.goto(sys.argv[1])
    expect(page.locator("main h1")).to_be_visible()

    def nav(role,name):
        page.select_option("#persona",str(role))
        page.locator(f'nav [title="{name}"]').click()

    def button(name):
        return page.locator("main, dialog").get_by_role("button",name=name,exact=True)

    nav(1,"Hospital policies")
    button("Edit CBA rules").click()
    page.get_by_label("Effective staffing date").fill("2026-12-15")
    page.get_by_label("Minimum rest clause").fill("Sample § 7A")
    page.get_by_label("Daily overtime after (minutes)").fill("60")
    page.get_by_label("Daily overtime after clause").fill("Sample § 8A")
    button("Save agreement revision").click()
    expect(page.locator("dialog")).to_be_hidden()
    assert page.evaluate("[agreementAt('2026-12-14').version,agreementAt('2026-12-15').version]") == [0,1]

    nav(1,"Nurses")
    page.locator(".employee").filter(has_text="H1-RN001").get_by_role("button",name="Edit",exact=True).click()
    page.get_by_label("Bargaining unit").select_option("sample-rn")
    button("Save").click()
    expect(page.locator("dialog")).to_be_hidden()

    page.evaluate("""()=>{
      const previous=readDay('2026-12-14'), next=readDay('2026-12-15')
      db.d['2026-12-14']=previous
      db.d['2026-12-15']=next
      previous.s=previous.s.filter(x=>x.i!==0).concat({i:0,u:0,a:420,b:1260})
      previous.events=[{i:0,u:0,t:420,type:'Clock in'},{i:0,u:0,t:1261,type:'Clock out'}]
      next.s=next.s.filter(x=>x.u!==0&&x.i!==0)
      next.acu[0]=[0,0,1,900]
      persist('Synthetic CBA pickup scenario',true)
    }""")
    nav(4,"Shift marketplace")
    page.evaluate("requestForm('2026-12-15',0,420,540,true)")
    expect(page.locator("#pickup-agreement")).to_contain_text("Sample § 7A")
    expect(page.locator("#pickup-agreement")).to_contain_text("599 min")
    button("Submit request").click()
    expect(page.locator("#err")).to_contain_text("Pickup blocked")

    page.get_by_label("Start",exact=True).fill("07:01")
    expect(page.locator("#pickup-agreement")).to_contain_text("Shortest affected rest 600 min")
    expect(page.locator("#pickup-agreement")).to_contain_text("Sample § 8A")
    expect(page.locator("#pickup-agreement")).to_contain_text("59 added overtime min")
    button("Submit request").click()
    expect(page.get_by_role("heading",name="My requests")).to_be_visible()

    nav(0,"Approvals")
    expect(button("Approve")).to_be_disabled()
    nav(1,"Approvals")
    expect(page.get_by_text("Current CBA review",exact=False)).to_be_visible()

    # Recheck a changed actual clock-out after the approval dialog has opened.
    button("Approve").click()
    page.get_by_label("Work-limit exception reason").fill("Synthetic review of the extra work")
    page.evaluate("readDay('2026-12-14').events.at(-1).t=1262")
    button("Confirm").click()
    expect(page.locator("#err")).to_contain_text("599 min rest")
    page.evaluate("readDay('2026-12-14').events.at(-1).t=1261")
    button("Confirm").click()
    expect(page.locator("dialog")).to_be_hidden()
    snapshot=page.evaluate("async()=>{await writeQueue;return readNetwork()}")
    SCHEMA.validate(snapshot)
    saved=snapshot["sites"][0]["requests"][0]
    assert saved["status"] == "Approved"
    assert saved["cbaAtRequest"]["rest"]["minutes"] == 600
    assert saved["cbaAtApproval"]["daily"]["clause"] == "Sample § 8A"
    assert "Nurse Manager" in saved["cbaApproval"]["actor"]
    assert not snapshot["sites"][1].get("collectiveAgreements")

    page.reload()
    nav(1,"Approvals")
    expect(page.get_by_text("Recorded CBA review",exact=False)).to_be_visible()
    nav(1,"Hospital policies")
    button("Edit CBA rules").click()
    page.get_by_label("Effective staffing date").fill("2026-12-16")
    page.get_by_label("Daily overtime after (minutes)").fill("1440")
    page.get_by_label("Weekly overtime after (minutes)").fill("840")
    page.get_by_label("Weekly overtime after clause").fill("Sample § 8B")
    page.get_by_label("When a pickup adds overtime").select_option("block")
    button("Save agreement revision").click()
    expect(page.locator("dialog")).to_be_hidden()
    page.evaluate("""()=>{
      const day=readDay('2026-12-16')
      db.d['2026-12-16']=day
      day.s=day.s.filter(x=>x.u!==0&&x.i!==0)
      day.acu[0]=[0,0,1,900]
    }""")
    nav(4,"Shift marketplace")
    page.evaluate("requestForm('2026-12-16',0,420,510,true)")
    expect(page.locator("#pickup-agreement")).to_contain_text("Sample § 8B")
    button("Submit request").click()
    expect(page.locator("#err")).to_contain_text("Agreement blocks pickups that add overtime")
    page.keyboard.press("Escape")
    assert page.evaluate("""()=>{
      const plan={pickup:true,d:'2026-12-16',u:0,a:420,b:510}
      return pickupAgreement({...plan,employeeId:db.staff[1].id})===null
    }""")
    page.set_viewport_size({"width":390,"height":844})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    browser.close()
    print("CBA pickup clauses, rest and overtime boundaries, approval recheck, and persistence passed")
