"""Run from the repository root with a fresh browser context and synthetic data."""
import json, sys, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from jsonschema import Draft202012Validator, FormatChecker
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=shutil.which('chromium'))
 p=b.new_page()
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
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
 assert p.locator('.lane').first.locator('.caseRow').count()==0
 p.locator('.lane').nth(1).locator('.caseRow').first.click()
 p.check('input[name=dedicated]')
 p.select_option('[name=level]','4')
 click('Save assessment')
 assert 'conflict' in p.inner_text('#err')
 p.select_option('[name=rn]','none')
 click('Save assessment')
 click('Balance workload');click('Apply plan')
 assert p.evaluate('required(0,420)')==6
 assert p.evaluate('rosterAt(0,420).people.some(x=>!x.rn)')
 assert p.evaluate('rosterAt(0,420).people.some(x=>x.rn&&x.dedicated)')
 p.screenshot(path='/tmp/shiftline-board.png')
 snapshot=save()
 validator=Draft202012Validator(json.loads(Path('docs/storage.schema.json').read_text()),format_checker=FormatChecker())
 validator.validate(snapshot)
 if '--fixture' in sys.argv:Path('docs/example.json').write_text(json.dumps(snapshot,indent=2)+'\n')
 p.reload();p.wait_for_selector('main h1');board()
 assert p.evaluate('required(0,420)')==6
 assert p.evaluate('rosterAt(0,1140).people.every(x=>!x.rn)')
 p.fill('[aria-label="Board time"]','11:00');p.locator('[aria-label="Board time"]').blur()
 click('＋ Admit');click('Admit')
 assert p.evaluate('caseCount(0,659)===16&&caseCount(0,660)===17')
 p.locator('.caseRow').filter(has_text='-A').first.click()
 click('Transfer or discharge');p.select_option('[name=dest]','1');click('Confirm')
 assert p.evaluate('caseCount(0,660)===16&&caseCount(1,660)===14')
 p.select_option('[aria-label="Patient unit"]','1')
 p.locator('.caseRow').filter(has_text='-A').first.click()
 click('Transfer or discharge');click('Confirm')
 assert p.evaluate('caseCount(1,660)===13')
 p.select_option('[aria-label="Patient unit"]','0')
 p.locator('.lane').nth(1).locator('.caseRow').first.drag_to(p.locator('.lane').first)
 assert p.evaluate('!rosterAt(0,660).people.find(x=>x.dedicated).rn')
 p.locator('.lane').first.locator('.caseRow').filter(has_text='1:1').drag_to(p.locator('.lane').nth(1))
 assert p.evaluate('!!rosterAt(0,660).people.find(x=>x.dedicated).rn')
 p.evaluate('D.s.find(x=>x.i===0).b=720;persist("Test early release")')
 assert p.evaluate('rosterAt(0,719).people.some(x=>x.rn===db.staff[0].id)')
 assert p.evaluate('!rosterAt(0,720).people.some(x=>x.rn===db.staff[0].id)')
 p.set_viewport_size(dict(width=360,height=810))
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 validator.validate(save())
 assert not errors,errors
 print('Clinical checks passed')
