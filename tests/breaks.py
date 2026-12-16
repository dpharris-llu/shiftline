"""Run from the repository root with a fresh browser context and synthetic data."""
import json, sys, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from jsonschema import Draft202012Validator, FormatChecker
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=shutil.which('chromium'))
 p=b.new_page()
 errors=[]
 p.on('pageerror',lambda e: print(e,flush=True) or errors.append(str(e)))
 p.goto(sys.argv[1])
 p.set_default_timeout(10000)
 p.wait_for_selector('main h1')
 def click(text):p.locator('main,dialog').get_by_role('button',name=text,exact=True).first.click()
 def board():
  p.select_option('#persona','2')
  click('Patient assignments')
 def save():
  return p.evaluate("""async()=>{await writeQueue;return await new Promise(res=>{const r=storeDB.transaction('data').objectStore('data').get('current');r.onsuccess=()=>res(r.result)})}""")
 board()
 assert p.locator('.caseRow').count()==16
 click('Balance workload');click('Apply plan')
 def breaks():p.click('nav [title="Break management"]')
 breaks()
 click('Generate plan');click('Save plan')
 assert not errors,errors
 assert p.evaluate("""()=>{
   const b=D.breaks[0]
   return b.relief&&rosterAt(0,b.a).people.some(x=>x.rn===b.relief)
    &&rosterAt(0,b.b).people.some(x=>x.rn===b.owner)
    &&D.breaks.every(x=>!x.relief||!coverageError(x))
 }""")
 click('Start');p.check('dialog input[type=checkbox]');click('Start break')
 click('Interrupt');p.check('dialog input[type=checkbox]');p.fill('[name=note]','Simulation');click('Confirm')
 click('Resume');click('Schedule remainder')
 assert p.evaluate('D.breaks.at(-1).minutes===left(D.breaks[0])')
 p.select_option('[aria-label="Break filter"]','Meal')
 click('Missed');p.fill('[name=note]','Simulation');click('Confirm')
 click('Edit');p.select_option('[name=relief]','');click('Save break')
 assert p.evaluate("""()=>{const b=D.breaks.find(x=>x.type==='Meal'&&x.status==='Planned')
 return !b.relief&&count(0,b.a)<D.s.filter(x=>x.u===0&&x.a<=b.a&&x.b>b.a).length}""")
 snapshot=save()
 validator=Draft202012Validator(json.loads(Path('docs/storage.schema.json').read_text()),format_checker=FormatChecker())
 validator.validate(snapshot)
 if '--fixture' in sys.argv:Path('docs/example.json').write_text(json.dumps(snapshot,indent=2)+'\n')
 p.reload();p.wait_for_selector('main h1')
 assert p.evaluate("D.breaks[0].status==='Interrupted'")
 assert not errors,errors
 print('Break checks passed')
