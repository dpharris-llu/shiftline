"""Weekly labor scenarios and offer cost checks."""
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
 p.click('nav [title="Labor costs"]')
 assert p.locator('progress').count()==5,errors
 assert p.evaluate("""()=>{
   if(addedCost('Full-time',2460,120)!==150||addedCost('Traveler',3000,0)!==0)return false
   const original=db.d
   db.d={}
   try{
     for(let i=0;i<7;i++)db.d[plus(monday(date),i)]={s:i<4?[{i:0,a:420,b:1080,u:0}]:[]}
     const t=db.staff.findIndex(p=>p.kind==='Traveler')
     db.d[monday(date)].s.push({i:t,a:420,b:660,u:1})
     const {total,agency,share}=laborReport(date)
     return total.minutes===2880&&total.ot===240&&total.premium===120&&total.base===3100&&agency.minutes===240&&Math.abs(share-100/12)<1e-6
   }finally{db.d=original}
 }""")
 click('Model hourly rates');p.fill('[name=r0]','80');click('Apply rates')
 assert p.evaluate("addedCost('Full-time',2460,120)===200")
 p.set_viewport_size(dict(width=375,height=820))
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.set_viewport_size(dict(width=1280,height=850))
 role(3);click('Request RN');click('Submit staffing request')
 click('Choose nurse')
 assert 'additional weekly cost' in p.inner_text('#why')
 validator.validate(save())
 p.reload();p.wait_for_selector('main h1')
 assert p.evaluate("jobs().length===1&&rateFor('Full-time')===60")
 assert not errors,errors
 print('Finance checks passed')
