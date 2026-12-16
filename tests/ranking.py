"""Test recommendation ordering and manual choice with synthetic records."""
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
 role(2);click('Request RN');click('Submit staffing request')
 role(0);click('Choose nurse')
 assert p.locator('[data-pick]').count()==3,errors
 assert p.locator('[data-pick]').first.get_attribute('aria-pressed')=='true'
 assert p.evaluate("""()=>{
   const r=jobs()[0],{choices}=rankCoverage(r,15)
   if(!choices.every(x=>!candidate(r,x.i,15).error))return false
   const top=choices[0]
   const saved={...db.d}
   for(let k=0;k<7;k++){
     const d=plus(monday(r.d),k)
     if(d!==r.d)db.d[d]={s:[{i:top.i,u:r.u,a:420,b:900}]}
   }
   const changed=rankCoverage(r,15).choices
   db.d=saved
   return changed[0].i!==top.i&&changed.find(x=>x.i===top.i).ot>0
 }""")
 second=p.locator('[data-pick]').nth(1)
 nurse=second.get_attribute('data-pick')
 second.click()
 assert p.input_value('[name=i]')==nurse
 p.fill('[name=travel]','20')
 assert p.input_value('[name=i]')==nurse
 click('Send offer')
 validator.validate(save())
 p.reload();p.wait_for_selector('main h1')
 assert p.evaluate('staffIndex(jobs()[0])')==int(nurse)
 assert not errors,errors
 print('Ranking checks passed')
