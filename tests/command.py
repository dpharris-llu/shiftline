from playwright.sync_api import sync_playwright
import sys,json,jsonschema
from pathlib import Path
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=__import__('shutil').which('chromium'))
 p=b.new_page()
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(sys.argv[1]);p.set_default_timeout(15000)
 def ready():
  p.wait_for_selector('main h1')
  p.evaluate('writeQueue')
 def get():
  return p.evaluate("""async()=>{await writeQueue;return await new Promise(res=>{const r=storeDB.transaction('data').objectStore('data').get('current');r.onsuccess=()=>res(r.result)})}""")
 ready()
 print(errors,p.inner_text('main')[:200],flush=True)
 x=get();assert sum(len(y['staff']) for y in x['sites'])==750
 schema=json.loads(Path('docs/storage.schema.json').read_text())
 validate=jsonschema.Draft202012Validator(schema,format_checker=jsonschema.FormatChecker()).validate
 validate(x)
 validate(json.loads(Path('docs/example.json').read_text()))
 p.click('nav [title="Hospital command center"]')
 assert p.locator('.commandGrid section').count()==8,errors
 p.evaluate("""()=>{D.s=D.s.filter(x=>x.u!==0);persist('Synthetic coverage test')}""")
 assert p.locator('.commandGrid .red').count()
 p.locator('.red details:nth-of-type(2) summary').first.click()
 p.locator('.red button').first.click()
 assert p.evaluate("""()=>{const g=forecast(420,660).find(r=>r.status==='Short now').windows[0], f=document.querySelector('form').elements;return +f.u.value===g.u&&min(f.a.value)===g.a&&timeEnd(f.b.value)===g.b}""")
 p.click('#submitBtn')
 validate(get())
 p.reload();ready()
 assert p.evaluate('jobs().length===1')
 p.select_option('#persona','3')
 p.click('nav [title="Hospital command center"]')
 p.select_option('[aria-label="Look ahead"]','480')
 p.evaluate("setBoardTime('06:45')")
 assert p.evaluate('forecast(1845,1860).every(r=>r.windows.every(g=>g.a>=1845&&g.b<=1860))')
 p.set_viewport_size(dict(width=360,height=810))
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 print('Command center passed')
