// Persistent network model. The UI resolves stable IDs to local array slots on load.
const facilityNames=['Valley Medical Center','Summit Community Hospital','Harbor Regional Hospital']
const unitNames=[
 ['Telemetry','Stepdown','Med-Surg','Medical ICU','Surgical ICU','Oncology','Orthopedics','Emergency'],
 ['Telemetry','Stepdown','Med-Surg','Critical Care','Rehabilitation','Cardiology','Neurology','Emergency'],
 ['Telemetry','Stepdown','Med-Surg','Pediatrics','Neonatal ICU','Maternity','Surgery','Emergency']]
const classes=['Full-time','Part-time','Per diem','Traveler','Float pool']
const firstNames='Alex Jamie Riley Taylor Parker Olivia June Lucas Fatima Jonah Lily Jade Kira Mateo Ethan Claire Amir James Nadia Ben Ruby Emma Vivian Ava Miles Priya Omar Lina Eli Ana'.split(' ')
const surnames='Santos Lopez Meyer Evans Singh Shaw Brown Ali Davis Reed Yu Wu Tan Brooks Foster Patel Reedman Wright Grant Fischer Kim Martin Flores Ray Wang Blake Huang Chen Cole Li'.split(' ')
let network,storeDB,site=0,selfId=0,revision=0,writeQueue=Promise.resolve(),failed=false
const randomBytes=()=>crypto.getRandomValues(new Uint8Array(32))
const encoded=data=>btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const uuid=()=>encoded(randomBytes())
const stamp=(d,m)=>plus(d,Math.floor(m/1440))+'T'+wall(m)
function buildSite(h,legacy){
  const prefix='H'+(h+1)
  const base=legacy||seed()
  const originalCount=base.staff.length
  base.id=prefix
  base.name=facilityNames[h]
  base.units=unitNames[h].map((name,u)=>({id:prefix+'-U'+(u+1),name,department:['Medicine','Progressive care','Medicine','Specialty','Specialty','Specialty','Surgery','Emergency'][u],costCenter:String(1000*(h+1)+u+1)}))
  base.anchor??=todayKey()
  base.requests??=[]
  base.audit=[]
  base.staff.forEach((p,i)=>{
    p.id=prefix+'-RN'+String(i+1).padStart(3,'0')
    p.kind=i>=12&&i<15?'Float pool':classes[i%4]
    if(h)p.n=synthetic(h*250+i)
  })
  base.poolStart=originalCount
  for(let i=0;i<Math.max(235,250-originalCount);i++){
    const u=Math.floor(i/26),j=base.staff.length
    base.staff.push({id:prefix+'-RN'+String(j+1).padStart(3,'0'),n:synthetic(h*250+j),
      skills:u<8?[u]:Array.from({length:8},(_,k)=>k),kind:u>=8?'Float pool':classes[i%4]})
  }
  for(const r of base.requests)r.employeeId=base.staff[0].id
  for(const [d,day] of Object.entries(base.d)){
    for(const x of day.s)if(x.u===3)x.u=8
    expandDay(day,d,base)
  }
  return base
}
function synthetic(j){return firstNames[j%30]+' '+surnames[Math.floor(j/30)%30]}
function expandDay(day,d,b){
  const start=b.poolStart, main=b.id==='H1'
  if(!main)day.acu=[[21,3,5,900],[21,3,5,660],[21,3,5,1140]]
  while(day.acu.length<8)day.acu.push(main?[25,3,6,1140]:[21,3,5,1140])
  const rotation=Math.floor(Date.parse(d)/86400000)%2
  for(let u=0;u<8;u++){
    const size=main&&u<3?[4,5,3][u]:main?7:6
    const base=start+26*u
    function add(offset,a,bTime){
      const i=base+(offset+rotation*12)%26
      if(b.staff[i].skills.includes(u))day.s.push({i,u,a,b:bTime})
    }
    if(u>=3||!main){
      if(u<3)day.s=day.s.filter(x=>x.u!==u)
      for(let j=0;j<size;j++){
        if(j===0){add(0,420,900);add(1,900,1380);add(2,1380,1860)}
        else{add(2*j+1,420,1140);add(2*j+2,1140,1860)}
      }
      if(u===7)day.s.at(-1).b=1560
    }else for(let j=0;j<size;j++)add(j,1140,1860)
  }
  return day
}
function navigateSite(h){
  site=h;db=network.sites[h];selfId=0
  U.splice(0,U.length,...db.units.map(u=>esc(u.name)),'Transit')
  try{localStorage.setItem(K+'.site',String(h))}catch{}
  switchRole(role)
}
function pack(){
  // Save stable references. Timings use local wall time in this prototype.
  for(const b of network.sites){
    function tag(x,d){
      x.id??=uuid()
      if(x.i!==undefined)x.employeeId=b.staff[x.i].id
      x.unitId=b.units[x.u]?.id??'TRANSIT'
      if(x.t!==undefined)x.at=stamp(d,x.t)
      else{x.start=stamp(d,x.a);x.end=stamp(d,x.b)}
      if(x.original)tag(x.original,d)
    }
    for(const [d,day] of Object.entries(b.d)){
      day.s.forEach(x=>tag(x,d));day.events.forEach(x=>tag(x,d))
    }
    b.requests.forEach(x=>tag(x,x.d))
  }
  return structuredClone(network)
}
function restore(data){
  for(const b of data.sites){
    const people=new Map(b.staff.map((p,i)=>[p.id,i]))
    function link(x){
      if(x.i!==undefined)x.i=people.get(x.employeeId)
      x.u=x.unitId==='TRANSIT'?8:b.units.findIndex(u=>u.id===x.unitId)
      if(x.original)link(x.original)
    }
    for(const day of Object.values(b.d)){day.s.forEach(link);day.events.forEach(link)}
    b.requests.forEach(link)
  }
  return data
}
function dbOpen(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('shiftline-network',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('data')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>resolve(request.result)
  })
}
function saveNetwork(verifyCommit=false){
  if(!storeDB||failed)return
  const snapshot=pack()
  const expected=revision++
  snapshot.revision=revision
  writeQueue=writeQueue.then(()=>new Promise((resolve,reject)=>{
    if(failed)return resolve()
    const tx=storeDB.transaction('data','readwrite'),s=tx.objectStore('data')
    const read=s.get('current')
    read.onsuccess=()=>{
      if((read.result?.revision??0)!==expected)return tx.abort()
      s.put(snapshot,'current')
    }
    tx.oncomplete=resolve;tx.onabort=reject
  })).catch(()=>{
    failed=true;saved=false
    $('#storageError').hidden=false
    if(!verifyCommit)render()
  })
}
function readNetwork(){
  return new Promise((resolve,reject)=>{
    const request=storeDB.transaction('data').objectStore('data').get('current')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
async function restoreSavedNetwork(){
  try{
    const snapshot=await readNetwork()
    if(!snapshot)return render()
    network=restore(snapshot)
    db=network.sites[site]
    if(!db.staff[selfId]){selfId=0;timeClock.selectEmployee(0)}
    U.splice(0,U.length,...db.units.map(u=>esc(u.name)),'Transit')
    render()
  }catch{
    render()
  }
}
async function boot(){
  let data
  try{
    storeDB=await dbOpen()
    data=await readNetwork()
  }catch{saved=false;storeDB=null;$('#storageError').hidden=false}
  if(data){
    network=restore(data);revision=data.revision
  }else{
    let previous
    try{previous=JSON.parse(localStorage.getItem(K))}catch{throw Error('Existing browser storage cannot be read')}
    network={schema:4,sites:facilityNames.map((_,h)=>buildSite(h,h?null:previous))}
  }
  try{site=Number(localStorage.getItem(K+'.site'))||0}catch{}
  role=roles[initialRole]?initialRole:0
  navigateSite(network.sites[site]?site:0)
  if(!data)saveNetwork()
}
function saveAudit(msg){
  db.audit.unshift({id:uuid(),at:new Date().toISOString(),actor:identity(role),role,date,message:msg})
  db.log.unshift(identity(role)+' · '+date+' · '+msg)
}
function staffIndex(r){return db.staff.findIndex(p=>p.id===r.employeeId)}
function resetSite(){
  if(!confirm('Reset all dates and employees at this hospital? Other sites stay unchanged.'))return
  network.sites[site]=buildSite(site)
  navigateSite(site);persist('Hospital demo reset')
}
function hospitalBoard(){
  return `<section class="next pad"><h2>Hospital network</h2><p>${network.sites.reduce((n,s)=>n+s.staff.length,0)} RNs · 24 units · Select a hospital to work on its schedule.</p>
    ${network.sites.map((h,i)=>`<div class="list row"><b>${h.name}</b><small>${h.staff.length} employees · ${h.staff.filter(p=>p.kind==='Float pool').length} in float pool</small><button class=right onclick="navigateSite(${i})">${i===site?'Current site':'Open hospital'}</button></div>`).join('')}</section>
    <section class=next><div class="pad row"><h2>${db.name}</h2><button class=right onclick="go(29)">Hospital policies</button><button onclick="rules()">Staffing rules</button></div>
    ${db.units.map((x,u)=>`<div class="list row"><b>${U[u]}</b><small>${x.id} · ${esc(x.department)} · Cost center ${esc(x.costCenter)} · ${D.acu[u][0]} patients</small><small>CA · ${californiaUnitRule(u)?.label??'Unmapped'}</small>
      <button class=right onclick="configureUnit(${u})">Edit unit</button><button onclick="editCaliforniaUnitType(${u})">Map California unit type</button></div>`).join('')}</section>`
}
function configureUnit(u){
  const x=db.units[u]
  modal('Unit configuration', ['name','department','costCenter'].map((k,i)=>`<label>${['Unit name','Department','Cost center'][i]}<input required maxlength="36" name="${k}" value="${esc(x[k])}"></label>`).join('')+
    '<fieldset><legend>Required credentials</legend>'+clinicalKeys.map(k=>`<label><input type=checkbox name="card${k}" ${requiredCards(u).includes(k)?'checked':''}> ${k}</label>`).join('')+'</fieldset>'+
    sel('High-acuity workload window','highWindow',[opt('before','Before the unit acuity time',higherAcuityAfter(u)?'after':'before'),
      opt('after','After the unit acuity time',higherAcuityAfter(u)?'after':'before')].join('')),v=>{
    const fields=Object.fromEntries(['name','department','costCenter'].map(k=>[k,v[k].trim()]))
    if(Object.values(fields).some(value=>!value))return 'All fields are required.'
    if(db.units.some(y=>y!==x&&y.name.toLowerCase()===fields.name.toLowerCase()))return 'Choose a unique name.'
    Object.assign(x,fields,{requiredCards:clinicalKeys.filter(k=>v['card'+k]),highAcuityAfter:v.highWindow==='after'})
    U[u]=esc(x.name);persist('Updated '+x.id,true)
  })
}
function rules(){
  modal('Hospital staffing rules',`<p>Applies to every date at ${db.name}. This is a demonstration rule, not a clinical standard.</p><label>Workload points per RN<input name=points type=number required min=1 max=10 value="${db.points||4}"></label><p>Minimum headcounts are set per unit and date in Acuity.</p>`,v=>{
    db.points=+v.points;persist('Workload points per RN set to '+db.points)
  })
}
function directory(){
  return `<section class="next pad"><div class=row><input aria-label="Find nurse" placeholder="Search name or ID" oninput="searchTeam()" id=query><select aria-label="Employment type" id=kind onchange="searchTeam()">${opt('','All employment types','')+classes.map(k=>opt(k,k,'')).join('')}</select><span id=matches></span></div></section>`+team()
}
function searchTeam(){
  let n=0
  document.querySelectorAll('.employee').forEach((el,i)=>{
    const p=db.staff[i],show=(!$('#kind').value||p.kind===$('#kind').value)&&(p.n+' '+p.id).toLowerCase().includes($('#query').value.toLowerCase())
    el.style.display=show?'flex':'none';if(show)n++
  })
  $('#matches').textContent=n+' nurses'
}
function timeEnd(s){return s==='07:00'?1860:min(s)}
function preset(v){
  if(!v)return
  const [a,b]=v.split(',')
  $('input[name=a]').value=a;$('input[name=b]').value=b
}
const presetSelect=`<label>Shift pattern<select onchange="preset(this.value)"><option value="">Custom hours</option><option value="07:00,19:00">Day · 07–19</option><option value="07:00,15:00">Morning · 07–15</option><option value="15:00,23:00">Evening · 15–23</option><option value="19:00,07:00">Night · 19–07</option><option value="23:00,07:00">Night · 23–07</option><option value="23:00,03:00">Partial · 23–03</option></select></label>`
tabs.push('Hospital network','Patient census')
navIcons.push('hospital','users')
roles[0][2].push(12)
for(const r of [0,1,2,3,5])roles[r][2].push(13)
