"""California classification, room-level review prompts and recorded coverage gaps."""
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
    page = browser.new_page(viewport={"width": 1360, "height": 900}, timezone_id="UTC")
    page.clock.set_fixed_time(datetime(2026, 12, 14, 12, tzinfo=timezone.utc))
    page.goto(sys.argv[1])
    expect(page.locator("main h1")).to_be_visible()

    def nav(name):
        page.locator(f'nav button[title="{name}"]').click()

    def mapping(kind):
        page.get_by_role("button", name="Map California unit type", exact=True).click()
        page.get_by_label("California unit type").select_option(kind)
        page.get_by_role("button", name="Save classification").click()
        expect(page.locator("dialog")).not_to_be_visible()

    assert page.evaluate("Object.fromEntries(Object.entries(californiaUnitRules).filter(([k,r])=>r.cap).map(([k,r])=>[k,r.cap]))") == {
        "critical":2,"nicu":2,"labor":2,"antepartum":4,"postpartum":6,"pediatric":4,"pacu":2,
        "stepdown":3,"telemetry":4,"medsurg":5,"specialty":4,"psychiatric":6,
    }
    page.evaluate("""()=>{
      db.points=10
      D.acu[0]=[9,0,0,900]
      D.s=D.s.filter(x=>x.u!==0&&x.i!==0&&x.i!==1)
      D.s.push({i:0,u:0,a:420,b:1140},{i:1,u:0,a:420,b:1140})
    }""")
    nav("Staffing safeguards")
    assert page.evaluate("required(0,420)") == 1
    mapping("telemetry")
    expect(page.get_by_text("Below California staffing minimum", exact=True)).to_be_visible()
    assert page.evaluate("required(0,420)") == 3
    assert page.evaluate("protectedStaffingMinimum(D,0,420,5)") == 5
    assert page.evaluate("californiaStaffingMinimum(D,0,420,{census:13})") == 4
    assert page.evaluate("[4,5].map(n=>invalidLoad(Array.from({length:n},()=>({points:1})),0))") == [False,True]

    nav("Hospital command center")
    telemetry=page.locator("main .commandGrid section").filter(has=page.get_by_role("heading",name="Telemetry",exact=True))
    expect(telemetry.get_by_text("Projected intervals below California minimum")).to_be_visible()
    expect(telemetry.get_by_text("2 projected / 3 required",exact=False)).to_be_visible()

    page.evaluate("""()=>{
      for(const [i,t] of [[0,420],[1,420],[2,500]]){
        const id=db.staff[i].id,unit=db.units[0].id
        appendLive(D,id,unit,t,'CheckIn')
        appendLive(D,id,unit,t,'Accept')
      }
      persist('Synthetic confirmed coverage')
    }""")
    nav("Live coverage")
    page.get_by_label("Board time").fill("08:19")
    page.get_by_label("Board time").dispatch_event("change")
    expect(page.get_by_text("Below California staffing minimum", exact=True)).to_be_visible()
    expect(page.get_by_text("2 confirmed / 3 required",exact=False)).to_be_visible()
    page.get_by_label("Board time").fill("08:20")
    page.get_by_label("Board time").dispatch_event("change")
    expect(page.get_by_text("Below California staffing minimum", exact=True)).to_have_count(0)
    expect(page.get_by_text("Elapsed intervals below California minimum")).to_be_visible()
    expect(page.get_by_text("07:00–08:20 · 1 short",exact=True)).to_be_visible()

    nav("Staffing safeguards")
    page.get_by_label("Safeguard unit").select_option("7")
    mapping("emergency")
    expect(page.get_by_text("Verify 1:4 for patients receiving treatment",exact=False)).to_be_visible()
    assert page.evaluate("californiaStaffingMinimum(D,7,420)") == 0
    nav("Live coverage")
    page.get_by_label("Live unit").select_option("7")
    expect(page.get_by_text("Below California ED presence minimum",exact=False)).to_be_visible()

    nav("Staffing safeguards")
    page.get_by_label("Safeguard unit").select_option("1")
    mapping("primaryClinic")
    expect(page.get_by_text("Review § 75028", exact=False)).to_be_visible()
    assert page.evaluate("californiaStaffingMinimum(D,1,420)") == 0

    stored=page.evaluate("async()=>{await writeQueue;return readNetwork()}")
    SCHEMA.validate(stored)
    assert [u.get("californiaUnitType") for u in stored["sites"][0]["units"]][:2] == ["telemetry","primaryClinic"]
    page.reload()
    nav("Staffing safeguards")
    expect(page.get_by_text("1 licensed nurse to 4 patients",exact=False)).to_be_visible()
    page.set_viewport_size({"width":390,"height":844})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    browser.close()
    print("California ratio mapping, projected and confirmed alerts, live recovery and clinic review passed")
