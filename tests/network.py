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

 def click(t):p.locator('main,dialog').get_by_role('button',name=t,exact=False).first.click()
 click('Add shift')
 p.select_option('[name=i]','14')
 p.fill('[name=a]','19:00');p.fill('[name=b]','07:00');click('Save shift')
 assert p.evaluate('D.s.at(-1).b')==1860
 p.evaluate('writeQueue');p.reload();ready()
 assert p.evaluate('D.s.at(-1).end.endsWith("T07:00")')
 click('Add shift')
 p.select_option('[name=i]','14')
 p.fill('[name=a]','23:00');p.fill('[name=b]','03:00');click('Save shift')
 assert 'Overlapping' in p.inner_text('#err')
 p.keyboard.press('Escape')
 p.select_option('#persona','4');p.select_option('[aria-label="Demo employee"]','14')
 assert '07:00 +1' in p.inner_text('main')
 p.select_option('[aria-label="Hospital"]','1')
 assert p.evaluate('db.id')=='H2'
 p.select_option('#persona','0')
 p.click('nav [title="Hospital network"]')
 print(p.inner_text('main')[:200],flush=True)
 for i in range(3):
  p.select_option('[aria-label="Hospital"]',str(i))
  p.click('nav [title="Patient census"]')
  print(p.inner_text('main')[:100],flush=True)
 p.evaluate('writeQueue')
 validate(get())
 print('errors',errors,flush=True)
 assert not errors
 p=b.new_page()
 legacy=json.loads(Path('tests/legacy.json').read_text())
 p.add_init_script("localStorage.setItem('shiftline.demo.3',JSON.stringify("+json.dumps(legacy)+"))")
 p.goto(sys.argv[1]);ready()
 y=get()['sites'][0]
 assert y['requests'][0]['employeeId']==y['staff'][0]['id']
 assert y['d']['2027-03-11']['events'][0]['checks']['review']
 p.reload();ready()
 assert get()['sites'][0]['d']==y['d']
 validate(get())
 print('legacy passed')
