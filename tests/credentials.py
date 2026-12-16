"""Synthetic expiry, competency and coverage checks."""
import sys,shutil,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from jsonschema import Draft202012Validator,FormatChecker
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=shutil.which('chromium'))
 p=b.new_page()
 errors=[]
 p.on('pageerror',lambda e:print(e,flush=True) or errors.append(str(e)))
 p.goto(sys.argv[1]);p.set_default_timeout(12000)
 p.wait_for_selector('main h1')
 def click(t):p.locator('main,dialog').get_by_role('button',name=t,exact=True).first.click()
 def role(n):
  p.select_option('#persona',str(n))
  click('Open inbox →')
 def save():
  return p.evaluate("""async()=>{await writeQueue;return await new Promise(res=>{const r=storeDB.transaction('data').objectStore('data').get('current');r.onsuccess=()=>res(r.result)})}""")
 validator=Draft202012Validator(json.loads(Path('docs/storage.schema.json').read_text()),format_checker=FormatChecker())
 validator.validate(save())
 validator.validate(json.loads(Path('docs/example.json').read_text()))
 def cards():p.click('nav [title="Credentials"]')
 cards()
 before=p.evaluate('count(0,420)')
 click('Edit credentials')
 p.fill('[name=RN]','')
 click('Save credentials')
 assert p.evaluate("count(0,420)")==before-1
 assert p.evaluate("candidate({u:1,d:date,a:660,b:900},0,15).error==='RN missing'")
 p.select_option('[aria-label="Credential status"]','Shift risks')
 assert 'RN missing' in p.inner_text('main')
 snapshot=save()
 validator.validate(snapshot)
 if '--fixture' in sys.argv:Path('docs/example.json').write_text(json.dumps(snapshot,indent=2)+'\n')
 p.reload();p.wait_for_selector('main h1')
 assert p.evaluate('db.staff[0].clinicalExpiry.RN===null')
 cards();click('Edit credentials')
 p.fill('[name=RN]',p.evaluate('date'));click('Save credentials')
 assert p.evaluate("count(0,420)")==before
 assert p.evaluate("!credentialIssue(db.staff[0],0,date,1440)&&!!credentialIssue(db.staff[0],0,date,1441)")
 p.select_option('#persona','4');cards()
 assert not p.locator('main button').filter(has_text='Edit credentials').count()
 assert not errors,errors
 print('Credential checks passed')
