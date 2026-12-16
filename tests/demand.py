"""Demand forecast, clinical separation and future request routing."""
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
 def forecast():p.click('nav [title="Demand forecast"]')
 forecast()
 assert p.locator('.outlook details').count()==12,errors
 p.select_option('[aria-label="Forecast unit"]','0')
 p.select_option('[aria-label="Forecast mode"]','Sample surge')
 assert p.evaluate("demandTimeline().some(r=>r.census===18)&&demandTimeline().some(r=>r.census===17)")
 p.select_option('[aria-label="Forecast mode"]','Plan')
 tomorrow=p.evaluate('plus(date,1)')
 click('Add assumption')
 p.fill('[name=d]',tomorrow)
 p.fill('[name=a]','10:17')
 p.fill('[name=qty]','40')
 click('Save assumption')
 assert p.evaluate("""()=>{
   const rows=demandTimeline(),r=rows.find(x=>x.d===plus(date,1)&&x.a===617)
   return r.census===56&&r.short>r.base&&caseCount(0)===16&&rows.reduce((n,x)=>n+x.b-x.a,0)===4320
 }""")
 p.select_option('[aria-label="Forecast mode"]','Baseline')
 assert p.evaluate('demandTimeline().every(x=>x.short===x.base)')
 p.select_option('[aria-label="Forecast mode"]','Plan')
 p.select_option('[aria-label="Forecast horizon"]','24')
 assert p.locator('.outlook details').count()==4
 p.evaluate("setBoardTime('22:15')")
 assert p.evaluate('demandTimeline().reduce((n,x)=>n+x.b-x.a,0)===1440')
 p.set_viewport_size(dict(width=375,height=820))
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.set_viewport_size(dict(width=1280,height=850))
 p.locator('main .list').filter(has_text='10:17–').first.get_by_role('button').click()
 click('Submit staffing request')
 assert p.evaluate('jobs()[0].d')==tomorrow
 validator.validate(save())
 p.reload();p.wait_for_selector('main h1')
 assert p.evaluate('flowRows()[0].qty===40')
 forecast();click('Edit');click('Remove')
 assert p.evaluate('flowRows().length===0')
 assert not errors,errors
 print('Demand checks passed')
