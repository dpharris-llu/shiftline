
const $=x=>document.querySelector(x),dlg=$('dialog'),K='shiftline.demo.3',U=['Telemetry','Stepdown','Med-Surg','Transit'],colors=['#127d72','#425fc1','#8050ad','#68758c'],bg=['#d7f3ed','#e1e9ff','#eee2fa','#dce1e8'],css=u=>`--c:${u===8?'#68758c':colors[u%3]};--bg:${u===8?'#dce1e8':bg[u%3]}`,dot=u=>`<i class=dot style="${css(u)}"></i>`,pad=x=>String(x).padStart(2,'0'),wall=n=>pad(Math.floor(n/60)%24)+':'+pad(n%60),tm=n=>wall(n)+(n>=1440?' +1':''),min=s=>s?+s.slice(0,2)*60 + +s.slice(3)+(s<'07:00'?1440:0):NaN,esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),tabs=['Schedule','Acuity','Nurses','Time clock','Activity']
function seed(){return {staff:['Maya Chen','James Wilson','Aisha Patel','Noah Lee','Sofia Rivera','Elena Ortiz','Eli Martin','Grace Kim','Liam Carter','Anna Ford','Ben Park','Jade Lewis','Owen Cruz','Rosa Diaz','Amir Shah'].map((n,i)=>({n,skills:i===0||i>=12?[0,1,2]:i<5?[0]:i<9?[1]:[2,0]})),d:{},log:[]}}
let db=seed(),saved=true,tab=0,unit=-1,date=new Date().toLocaleDateString('sv-SE'),D,timer
function day(){
  db.requests??=[]
  db.anchor??=todayKey()
  D=db.d[date]??=sample(date)
}
function persist(msg){reconcilePlans();if(msg)saveAudit(msg);saveNetwork();dlg.close();render();if(msg){$('#toast').hidden=false;$('#toast').textContent=msg;clearTimeout(timer);timer=setTimeout(()=>$('#toast').hidden=true,2500)}}
function required(u,t,day=D){if(day.care?.[u])return demand(day,u,t);let [c,h,f,end]=day.acu[u];return Math.max(f,Math.ceil((c+((u===1?t>=end:t<end)?h:0))/(db.points||4)))}
function count(u,t,s=D.s,day=D){return coverageRoster(day,s).filter(x=>x.u===u&&x.a<=t&&t<x.b).length}
function gaps(u,s=D.s,day=D){
  s=coverageRoster(day,s)
  const change=day.acu[u][3]
  const delta=new Map([[420,0],[1860,0],[change,0]])
  for(const p of day.care?.[u]||[]){delta.set(p.a,0);delta.set(p.b,0)}
  for(const x of s)if(x.u===u){
    delta.set(x.a,(delta.get(x.a)||0)+1)
    delta.set(x.b,(delta.get(x.b)||0)-1)
  }
  const times=[...delta.keys()].sort((a,b)=>a-b),out=[]
  let active=0
  for(let i=0;i<times.length-1;i++){
    const a=times[i],b=times[i+1]
    active+=delta.get(a)
    const n=required(u,a,day)-active
    if(n<=0)continue
    const p=out.at(-1)
    if(p&&p.b===a&&p.n===n)p.b=b
    else out.push({u,a,b,n})
  }
  return out
}
const amount=g=>g.reduce((n,x)=>n+(x.b-x.a)*x.n,0),opt=(v,t,k)=>`<option value="${v}" ${v==k?'selected':''}>${esc(t)}</option>`,units=k=>db.units.map(x=>x.name).map((n,i)=>opt(i,n,k)).join(''),staff=k=>db.staff.map((p,i)=>opt(i,p.n+' · '+p.id,k)).join(''),person=i=>`<div class=person><span class=avatar>${esc(db.staff[i].n.split(' ').map(x=>x[0]).join('').slice(0,2))}</span><div><b>${esc(db.staff[i].n)}</b><br><small>RN · ${db.staff[i].kind==='Float pool'?'Float pool':U[db.staff[i].skills[0]]}</small></div></div>`
const roles=[
  ['Jordan Mitchell','Central Staffing Coordinator',[0,1,2,3,4],'Staffing schedule'],
  ['Priya Shah','Nurse Manager',[0,2,4],'Unit scheduling'],
  ['Elena Brooks','Charge Nurse',[1,0,4],'Unit coverage'],
  ['Daniel Reyes','House Supervisor',[5,0,4],'Hospital staffing'],
  [null,'Staff Nurse',[6,3],'My schedule'],
  ['Victoria James','Nursing Executive',[5,4],'Coverage overview']
]
tabs.push('Overview','My schedule')
let role=0
function switchRole(id){
  document.body.classList.remove('drawer')
  queueFilter='All';filterUnit=-1;filterStaff=-1
  cardSearch='';cardFilter='All';breakFilter="All";role=id
  tab=roles[id][2][0]
  unit=id===1?0:id===2?1:-1
  who=selfId
  try{localStorage.setItem(K+'.role',String(id))}catch{}
  render()
}
function identity(i){return (roles[i][0]??db.staff[selfId].n)+' — '+roles[i][1]}
function overview(){
  return '<section><h2 class=pad>Projected shortages by unit</h2>'+D.acu.map((_,u)=>{
    let g=gaps(u)
    return `<div class="list row"><b>${U[u]}</b><span>${g.map(x=>tm(x.a)+'–'+tm(x.b)+' · '+x.n+' RN short').join(' / ')||'Covered all shift'}</span><b class=right>${amount(g)} RN-min short</b>${role===3?`<button onclick="tab=0;unit=${u};render()">Review unit</button>`:''}</div>`
  }).join('')+'</section>'
}
function mySchedule(){
  let shifts=D.s.filter(x=>x.i===selfId).sort((a,b)=>a.a-b.a)
  return `<section style="margin-top:20px"><div class=pad>${person(selfId)}</div>${shifts.map(x=>`<div class="list row">${dot(x.u)}<b>${U[x.u]}</b><span class=right>${tm(x.a)} – ${tm(x.b)}</span></div>`).join('')||'<p class=pad>No shifts scheduled</p>'}</section>`
}
function render(){
day()
$('#persona').innerHTML=roles.map((_,i)=>opt(i,identity(i),role)).join('')
shell()
$('main').innerHTML=`<div class=row><div><h1>${[roles[role][3],'Census & acuity','Nursing team','Virtual time clock','Change history',roles[role][3],'My schedule',pageNames[role],tabs[8],tabs[9],tabs[10],tabs[11],tabs[12],tabs[13],tabs[14],tabs[15],tabs[16],tabs[17],tabs[18],tabs[19],tabs[20]][tab]}</h1><small>${tab===4||tab===10||tab===11||tab===12?'All dates':'07:00 – 07:00 next day · +1 means tomorrow'}</small></div><div class="row right">${tab===7&&role===0?'<button onclick="go(12)">Hospital network</button>':''}${tab===7&&role===2?'<button class=primary onclick="go(1)">Update acuity</button><button onclick="go(14)">Patient assignments</button>':''}${tab>=8&&tab<=11&&role===4?'<button class=primary onclick="requestForm(dates().find(d=>d>=todayKey()&&!readDay(d).s.some(x=>x.i===selfId))||todayKey(),1,660,900)">＋ Request shift</button>':''}${tab!==4&&tab<8||tab>=13?`<input aria-label="Schedule date" type=date value="${date}" onchange="if(this.value){date=this.value;render()}">`:''}${(!tab&&role!==2||tab===7&&[0,1,3].includes(role))?(role===1?'':'<button onclick="floatForm()">⇄ &nbsp; Float nurse</button>')+'<button class=primary onclick="edit()">＋ Add shift</button>':tab===2?'<button class=primary onclick="profile()">＋ Add nurse</button>':''}</div></div>${role===4?`<div class="next row"><b>Demo employee</b><select aria-label="Demo employee" onchange="selfId=+this.value;switchRole(4)">${staff(selfId)}</select></div>`:''}${tab===7?commandLink()+jobNotice()+breakNotice():""}${tab===7&&[0,1,4].includes(role)?`<section class="planbar row pad"><button class=link onclick="go(8)">${icon('schedule')} Six-week calendar</button><button class=link onclick="go(9)">Shift marketplace</button><button class="right link" onclick="go(${role===4?11:10})">${role===4?'My requests':'Approvals'} · ${pending().length} pending</button></section>`:''}${tab<2||tab===5?cards():''}${[schedule,acuity,directory,clock,historyView,overview,mySchedule,dashboard,calendar,market,inbox,inbox,hospitalBoard,clinicalCensus,assignments,jobBoard,breaksBoard,commandBoard,laborBoard,credentialBoard,demandBoard][tab]()}<footer class=row><small>${saved?'● Local browser storage':'⚠ Storage unavailable · session only'} &nbsp; · &nbsp; Synthetic demo only &nbsp; · &nbsp; New dates start with a sample roster.</small><button class="link right" onclick="resetSite()">Reset hospital</button></footer>`
if(role!==0)$('footer button').remove()
if([1,3,5].includes(role))document.querySelectorAll('.card').forEach(c=>{c.disabled=true;c.style.cursor='default'})
if(role===2&&tab===0){
  document.querySelectorAll('.grid button').forEach(b=>{b.disabled=true;b.style.cursor='default';b.textContent=b.textContent.replace('＋ Fill ','').replace('＋ Available','Available')})
  $('.pad small').textContent='Scheduled coverage · Update demand in Acuity'
}
if(role===4&&tab===3)$('[aria-label=Nurse]').disabled=true
}
function cards(){return '<div class=cards>'+D.acu.map(([c,h],u)=>{let g=gaps(u),m=amount(g);return `<button class=card style="${css(u)}" onclick="acu(${u})"><div class=row><span>${dot(u)}${U[u]}</span><span class="right badge ${m?'warn':''}">${m?m+' RN-min short':'Covered'}</span></div><div style="margin-top:12px"><b>${caseCount(u)}</b> <small>patients at ${tm(atMinute)} &nbsp; · &nbsp; ${required(u,420)} → ${required(u,1859)} RNs needed</small></div><div class=strip>${Array.from({length:96},(_,i)=>`<i title="${tm(420+i*15)}" class="${g.some(x=>x.a<435+i*15&&x.b>420+i*15)?'short':''}"></i>`).join('')}</div><div class=row><small>07:00</small><small class=right>07:00 +1</small></div></button>`}).join('')+'</div>'}
function pos(x){return `left:${(x.a-420)/14.4}%;width:${(x.b-x.a)/14.4}%;`}
function schedule(){let g=D.acu.flatMap((_,u)=>unit<0||unit===u?gaps(u):[])
return `<section><div class="row pad"><h2>Shift timeline</h2><select aria-label="Filter unit" onchange="unit=+this.value;render()">${opt(-1,'All units',unit)+units(unit)}</select><small class=right>Scheduled coverage · Select a shift to edit</small></div><div class=scroll><div class=grid><div class=axis>Registered nurse<div>${Array.from({length:13},(_,i)=>'<span>'+pad((7+i*2)%24)+'</span>').join('')}</div><span class=right>Hours</span></div>${g.map(x=>`<div class="line soft"><button class="link danger" onclick="edit(-1,${x.u},${x.a},${x.b})">＋ Fill ${U[x.u]} gap</button><div class=track><button title="${tm(x.a)}–${tm(x.b)}" class="bar gap ${x.b-x.a<90?'tight':''}" style="${pos(x)}" onclick="edit(-1,${x.u},${x.a},${x.b})">${x.b-x.a<90?'+':x.n+' RN needed · '+tm(x.a)+' – '+tm(x.b)}</button></div><b class="right danger">${x.b-x.a}m</b></div>`).join('')}${db.staff.map((p,i)=>{let a=D.s.filter(x=>x.i===i);if(unit<0&&!a.length)return '';if(unit>=0&&!a.some(x=>x.u===unit))return '';return `<div class=line>${person(i)}<div class=track>${a.length?a.map(x=>`<button class="bar ${x.b-x.a<70?'tight':''}" style="${css(x.u)};${pos(x)}" title="${U[x.u]} · ${tm(x.a)}–${tm(x.b)}" onclick="edit(${D.s.indexOf(x)})">${x.b-x.a<70?'·':U[x.u]+'　'+tm(x.a)+' – '+tm(x.b)}</button>`).join(''):`<button class=link onclick="edit(-1,0,420,1140,${i})">＋ Available</button>`}</div><b class=right>${+(a.reduce((n,x)=>n+x.b-x.a,0)/60).toFixed(2)}</b></div>`}).join('')}</div></div></section>`}
function modal(t,html,fn,btn='Save',extra=''){
$('#submitBtn').disabled=false;$('#title').textContent=t;$('#fields').innerHTML=html;$('#err').textContent='';$('#extras').innerHTML=extra;$('#submitBtn').textContent=btn
$('form').onsubmit=e=>{e.preventDefault();let msg=fn(Object.fromEntries(new FormData(e.target)));if(msg)$('#err').textContent=msg};dlg.showModal()}
const sel=(t,n,v)=>`<label>${t}<select required name=${n}>${v}</select></label>`,time=(t,n,v)=>`<label>${t}<input type=time required name=${n} value="${wall(v)}"></label>`
function edit(k=-1,u=unit<0?0:unit,a=420,b=1140,i=-1){
let old=D.s[k];if(old)({u,a,b,i}=old)
if(old?.caseId)return modal('Staffing request', '<p>This segment belongs to a staffing handoff. Review its history in the inbox.</p>',()=>{dlg.close();go(15)},'Open inbox')
if(old&&D.s.some(x=>(x===old||old.group&&x.group===old.group)&&breakDuty(D,x)))return showBlock('Resolve breaks and handbacks before changing this shift.')
if(old?.group)return modal('Float itinerary',D.s.filter(x=>x.group===old.group).sort((a,b)=>a.a-b.a).map(x=>`<p>${U[x.u]} · ${tm(x.a)} – ${tm(x.b)}</p>`).join('')+'<p>Canceling restores the original shift and recalculates both units.</p>',()=>{D.s=D.s.filter(x=>x.group!==old.group);D.s.push(old.original);persist('Float canceled')},'Cancel float')
if(i<0)i=db.staff.findIndex((p,j)=>!credentialIssue(p,u,date,b)&&!D.s.some(x=>x.i===j&&a<x.b&&b>x.a))
modal(old?'Edit assignment':'Add assignment',sel('Nurse','i',staff(i))+sel('Unit','u',units(u))+`${presetSelect}<p>07:00 to 07:00 next day. Times before 07:00 fall on the following date.</p><div class=pair>${time('Start','a',a)+time('End','b',b)}</div><p>Adjust either time for a partial pickup. Unfilled minutes stay on the timeline.</p>`,v=>{
let i=+v.i,u=+v.u,a=min(v.a),b=timeEnd(v.b)
if(!(a>=420&&a<b&&b<=1860))return 'End must follow start.'
const issue=credentialIssue(db.staff[i],u,date,b);if(issue)return issue
if(reliefBusy(D,db.staff[i].id,a,b))return "Overlapping relief duty."
if(D.s.some((x,j)=>j!==k&&x.i===i&&a<x.b&&b>x.a))return 'Overlapping assignment. Edit the existing shift or use Float nurse.'
D.s[old?k:D.s.length]={i,u,a,b};unit=-1;tab=0;persist(db.staff[i].n+' · '+U[u]+' '+tm(a)+'–'+tm(b))},'Save shift',old?`<button type=button class=danger onclick="D.s.splice(${k},1);persist('Shift removed')">Remove shift</button>`:'')}
function floatForm(){
let opts=D.s.map((x,k)=>!x.group&&!x.caseId&&db.staff[x.i].skills.length>1?opt(k,db.staff[x.i].n+' · '+U[x.u]+' '+tm(x.a)+'–'+tm(x.b),0):'').join('')
function plan(v){let x=D.s[v.k];if(!x)return 'No eligible assignments.'
let u=+v.u,a=min(v.a),b=timeEnd(v.b),end=timeEnd(v.end)
const issue=credentialIssue(db.staff[x.i],u,date,end);if(issue)return issue
if(u===x.u)return 'Choose another qualified unit.'
if(a<=x.a||b<=a||b>=end||end>x.b)return 'Departure, arrival and end must be in order within the current shift.'
if(breakDuty(D,x))return 'Resolve planned breaks and handbacks before floating.'
let group=Date.now(),pieces=[[x.u,x.a,a],[8,a,b],[u,b,end]]
if(end<x.b){let back=end+(b-a);if(back>x.b)return 'Allow enough time for return travel.';pieces.push([8,end,back]);if(back<x.b)pieces.push([x.u,back,x.b])}
let s=D.s.filter(y=>y!==x).concat(pieces.map(([u,a,b])=>({u,a,b,i:x.i,group,original:x})))
return {s,x,u}}
modal('Float nurse',sel('Current assignment','k',opts)+sel('Receiving unit','u',units(1))+`<div class=pair>${time('Depart','a',660)+time('Arrive','b',675)}</div>${time('End at destination','end',1140)}<p>Earlier end times include equal travel time back. Transit counts toward hours only.</p><div id=impact></div><label><input type=checkbox required> Both units approve the simulated handoff</label>`,v=>{
let r=plan(v);if(typeof r==='string')return r
if(amount(gaps(r.x.u,r.s))>amount(gaps(r.x.u)))return 'Release blocked. Add replacement coverage on the sending unit first.'
D.s=r.s;unit=-1;tab=0;persist(db.staff[r.x.i].n+' floated to '+U[r.u])},'Confirm float')
let update=()=>{let r=plan(Object.fromEntries(new FormData($('form'))));$('#impact').innerHTML=typeof r==='string'?r:[r.x.u,r.u].map(u=>`<p>${U[u]} shortage &nbsp; <b>${amount(gaps(u))} → ${amount(gaps(u,r.s))} RN-min</b></p>`).join('')}
$('#fields').oninput=update;dlg.onclose=()=>{$('#fields').oninput=null;dlg.onclose=null};update()}
function acuity(){return `<section class=pad><h2>Illustrative workload model</h2><p>Unit defaults apply until patient assessments are saved. Individual scores replace the default. Dedicated assignments reserve a separate RN. Each patient contributes one point. High acuity adds one more point per affected patient during the selected window. Divide points by ${db.points||4}, round up and apply the minimum floor.</p>${D.acu.map(([c,h,f,e],u)=>`<div class="row list"><b>${U[u]}</b> ${D.care?.[u]?'Individual assessments':h+' high acuity · '+(u===1?tm(e)+'–07:00 +1':'07:00–'+tm(e))} · Floor ${f}<button class=right onclick="acu(${u})">Edit demand</button></div>`).join('')}<p>Training example only. Orange segments indicate a projected shortage within a 15-minute interval. Clinical assignments and real staffing rules are outside this model.</p></section>`}
function acu(u){
if(D.care?.[u]){
  if(!mayPlan()){openWard(u);return}
  modal('Individual acuity',`<p>${U[u]} uses patient assessments for this staffing date. Update census and workload on Patient assignments.</p><label>Minimum RNs<input name=f type=number min=0 max=100 required value="${D.acu[u][2]}"></label>`,v=>{D.acu[u][2]=+v.f;persist('Updated unit floor')},'Save floor',`<button type=button onclick="dlg.close();openWard(${u})">Assignments</button>`)
  return
}
let [c,h,f,e]=D.acu[u];modal(U[u]+' demand',['Census','High-acuity patients','Minimum RNs'].map((t,i)=>`<label>${t}<input type=number min=0 max=100 required name=n${i} value="${[c,h,f][i]}"></label>`).join('')+time(u===1?'Higher workload starts':'Higher workload ends','e',e)+'<p>One RN per ${db.points||4} workload points, rounded up. Each high-acuity patient adds one point during the higher workload window.</p>',v=>{if(+v.n1>+v.n0)return 'High-acuity count exceeds census.';D.acu[u]=[+v.n0,+v.n1,+v.n2,min(v.e)];persist(U[u]+' demand updated')})}
function team(){return '<section style="margin-top:20px">'+db.staff.map((p,i)=>`<div class="row list employee">${person(i)}<small>${p.id} · ${p.kind}</small><span class=right>${p.skills.map(u=>U[u]).join(' · ')}</span><button onclick="profile(${i})">Edit</button></div>`).join('')+'</section>'}
function profile(i=db.staff.length){let p=db.staff[i]||{n:'',skills:[0]};modal('RN profile',sel('Employment type','kind',classes.map(k=>opt(k,k,p.kind)).join(''))+`<label>Demo name<input required maxlength=32 name=n value="${esc(p.n)}"></label>Qualified units${D.acu.map((_,u)=>`<label><input type=checkbox name=u${u} ${p.skills.includes(u)?'checked':''}> ${U[u]}</label>`).join('')}`,v=>{let skills=D.acu.map((_,u)=>u).filter(u=>v['u'+u]);if(!skills.length||!v.n.trim())return 'Enter a name and one or more units.'
if(Object.values(db.d).some(d=>d.s.some(x=>x.i===i&&x.u<8&&!skills.includes(x.u))))return 'Existing shifts require that skill.'
if(p.id&&Object.values(db.d).some(d=>breakRows(d).some(b=>occupied(b)&&b.relief===p.id&&!skills.includes(b.u))))return 'Relief assignments require that skill.'
db.staff[i]={...(!p.id?{clinicalExpiry:{RN:null,BLS:null,ACLS:null}}:db.staff[i]),id:p.id||uuid(),kind:v.kind,n:v.n.trim(),skills};persist('RN profile saved')})}
let who=0
function clock(){let ev=D.events.filter(e=>e.i===who),last=ev.at(-1),status=last?.type||'Clock out',actions=status==='Clock out'?['Clock in']:status==='Start meal'?['End meal']:['Start meal','Transfer','Clock out'],total=ev.reduce((n,e,i)=>n+(i&&ev[i-1].type!=='Clock out'&&ev[i-1].type!=='Start meal'?e.t-ev[i-1].t:0),0)
return `<section class=pad style="margin-top:20px"><h2>Record a demo punch</h2><p>Attendance is recorded separately from planned coverage. Clock in starts a one-time location check and uses your saved demo passkey. Coordinates stay on this screen only.</p><select aria-label=Nurse onchange="who=+this.value;render()">${staff(who)}</select><p>${D.s.filter(x=>x.i===who).sort((a,b)=>a.a-b.a).map(x=>U[x.u]+' '+tm(x.a)+'–'+tm(x.b)).join(' / ')||'No shift'}</p><div class=row><input type=time aria-label=Time id=punch value="${wall(last?Math.min(1860,last.t+60):D.s.find(x=>x.i===who)?.a??420)}"><select aria-label=Unit id=locationUnit>${units(last?.u??D.s.find(x=>x.i===who&&x.u!==8)?.u??db.staff[who].skills[0])}</select>${actions.map(t=>`<button class=primary onclick="recordPunch('${t}')">${t}</button>`).join('')}</div><p id=issue class=danger></p><h2>${total} worked minutes through last punch</h2>${ev.map(e=>`<p>${tm(e.t)} · ${e.type} · ${U[e.u]}${e.checks?'<br>'+(e.checks.located?'Location received':'No location')+' · '+(e.checks.verified?'Passkey checked':'No passkey check')+(e.checks.review?' · Review requested':''):''}</p>`).join('')}</section>`}
// Credentials and comparisons are local to this demo browser.
const bytes = data => new Uint8Array(data)
const randomBytes = () => crypto.getRandomValues(new Uint8Array(32))
const encoded = data => btoa(String.fromCharCode(...bytes(data))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
async function enrollDemoKey(i){
  const cred = await navigator.credentials.create({publicKey:{
    challenge:randomBytes(), rp:{name:'Shiftline demo'},
    user:{id:randomBytes(),name:'shiftline-demo-'+db.staff[i].id,displayName:'Shiftline demo '+db.staff[i].id},
    pubKeyCredParams:[{type:'public-key',alg:-7}],
    authenticatorSelection:{userVerification:'required',residentKey:'required'},
    timeout:60000,attestation:'none'
  }})
  const pk = cred.response.getPublicKey?.()
  if(!pk) throw Error('Unsupported key')
  const key={id:Array.from(bytes(cred.rawId)),pk:Array.from(bytes(pk))}
  db.staff[i].demoKey=key
  saveNetwork()
  return key
}
function rawSignature(buffer){
  const a=bytes(buffer), start=4+a[3]
  if(a[0]!==48||a[2]!==2||a[start]!==2)throw Error('Invalid signature')
  const result=new Uint8Array(64)
  for(const [end,x] of [[32,a.slice(4,start)],[64,a.slice(start+2)]]){
    const n=x[0]===0?x.slice(1):x
    if(!n.length||n.length>32)throw Error('Invalid signature')
    result.set(n,end-n.length)
  }
  return result
}
async function checkDemoKey(key){
  const challenge=randomBytes()
  const cred=await navigator.credentials.get({publicKey:{
    challenge,allowCredentials:[{type:'public-key',id:bytes(key.id)}],
    userVerification:'required',timeout:60000
  }})
  const {clientDataJSON,authenticatorData,signature}=cred.response
  const data=JSON.parse(new TextDecoder().decode(clientDataJSON))
  const auth=bytes(authenticatorData)
  const hash=async x=>bytes(await crypto.subtle.digest('SHA-256',x))
  const rpHash=await hash(new TextEncoder().encode(location.hostname))
  if(data.type!=='webauthn.get'||data.origin!==location.origin||data.challenge!==encoded(challenge)||
    encoded(cred.rawId)!==encoded(key.id)||(auth[32]&5)!==5||encoded(auth.slice(0,32))!==encoded(rpHash))return false
  const pk=await crypto.subtle.importKey('spki',bytes(key.pk),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
  const signed=new Uint8Array([...auth,...await hash(clientDataJSON)])
  return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pk,rawSignature(signature),signed)
}
// Load identical public data for every user. No coordinates in requests.
let placeData
async function placeName(lat,lon){
  if(!placeData)placeData=Promise.all(['california','places'].map(async file=>{
    const r=await fetch(file+'.json')
    if(!r.ok)throw Error('Place data unavailable')
    return r.json()
  })).catch(e=>{placeData=null;throw e})
  const [areas,places]=await placeData
  for(const [name,[west,south,east,north],rings] of areas){
    if(lon<west||lon>east||lat<south||lat>north)continue
    let inside=false
    for(const ring of rings){
      for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
        const x=ring[i],y=ring[i+1],xx=ring[j],yy=ring[j+1]
        if((y>lat)!==(yy>lat)&&lon<x+(xx-x)*(lat-y)/(yy-y))inside=!inside
      }
    }
    if(inside)return name+', California'
  }
  let best=25**2,result='City and state unavailable'
  const scale=Math.cos(lat*Math.PI/180)
  for(const [name,y,x] of places){
    const d=((lat-y)*111)**2+((lon-x)*111*scale)**2
    if(d<best){best=d;result='Nearest U.S. place · '+name}
  }
  return result
}

function clockInChecks(punch){
  const i=punch.i
  let key=db.staff[i].demoKey,located=false,verified=false,busy=false,locating=false
  modal('Clock in · '+tm(punch.t),`
    <p><b>${esc(db.staff[i].n)} · ${U[punch.u]} · ${date}</b></p>
    <p>Demo only. These checks run on this device. They cannot confirm employment or campus presence.</p>
    <section class="pad soft">
      <h2>1 · Phone location</h2>
      <p id="geoStatus" role="status">Request one location reading. Coordinates are neither saved nor sent to Shiftline.</p>
      <button id="geoBtn" type="button">Refresh location</button>
    </section>
    <section class="pad soft" style="margin-top:12px">
      <h2>2 · Passkey</h2>
      <p id="keyStatus" role="status">Your device chooses Face ID, fingerprint, PIN or another method. Creating a demo passkey saves it in your credential manager.</p>
      <button id="keyBtn" type="button">${key?'Verify passkey':'Create demo passkey'}</button>
    </section>
    <p>Missing a check? Save a demo punch marked for review.</p>`,
    ()=>{if(!busy&&located&&verified)finish(false)},'Confirm clock-in',
    '<button id="reviewBtn" type="button">Save for review</button>')
  const geo=$('#geoBtn'),pass=$('#keyBtn'),review=$('#reviewBtn'),geoText=$('#geoStatus'),keyText=$('#keyStatus')
  const active=()=>dlg.open&&geo.isConnected
  function update(){
    if(!active())return
    geo.disabled=locating
    pass.disabled=busy||verified
    review.disabled=busy||locating||located&&verified
    $('#submitBtn').disabled=busy||locating||!located||!verified
  }
  function finish(flag){
    if(!active()||busy)return
    D.events.push({...punch,checks:{located,verified,review:flag}})
    persist(db.staff[i].n+' · Clock in '+tm(punch.t)+(flag?' · Review requested':' · Local checks passed'))
  }
  review.onclick=()=>finish(true)
  geo.onclick=()=>{
    if(!navigator.geolocation||!isSecureContext){geoText.textContent='Location unavailable. Open the HTTPS site or save for review.';return}
    locating=true;located=false;update();geoText.textContent='Waiting for your location…'
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(!active())return
      located=true;locating=false
      const {latitude,longitude,accuracy}=coords
      geoText.innerHTML='<b>Finding city…</b><br>Latitude '+latitude.toFixed(6)+'°<br>Longitude '+longitude.toFixed(6)+'°<br>Estimated accuracy ±'+Math.ceil(accuracy)+' m'
      const city=geoText.firstChild
      placeName(latitude,longitude).then(name=>city.textContent=name).catch(()=>city.textContent='City and state unavailable')
      update()
    },e=>{
      locating=false;geoText.textContent=e.code===1?'Location denied. Allow location in site settings or save for review.':'Location unavailable. Try again or save for review.'
      update()
    },{enableHighAccuracy:true,timeout:12000,maximumAge:0})
  }
  pass.onclick=async()=>{
    if(!window.PublicKeyCredential||!isSecureContext){keyText.textContent='Passkeys unavailable. Use a supported browser over HTTPS or save for review.';return}
    busy=true;update();keyText.textContent='Follow the device prompt…'
    try{
      if(!key){
        key=await enrollDemoKey(i)
        pass.textContent='Verify passkey'
        if(!active())return
      }
      {
        verified=await checkDemoKey(key)
        keyText.textContent=verified?'Passkey verified locally.':'Verification failed. Retry or save for review.'
      }
    }catch(e){keyText.textContent='Passkey canceled or unavailable. Retry or save for review.'}
    finally{busy=false;update()}
  }
  update()
  if(key)pass.click()
  geo.click()
  dlg.addEventListener('close',()=>{geoText.textContent=''},{once:true})
}

function recordPunch(type){let t=min($('#punch').value),u=+$('#locationUnit').value,last=D.events.filter(e=>e.i===who).at(-1)
if(t===420&&last&&last.type!=='Clock out')t=1860
if(!(t>=420&&t<=1860)||last&&t<=last.t){$('#issue').textContent='Use a later time in the same 07:00–07:00 staffing day.';return}
if(type!=='Clock in'&&type!=='Transfer')u=last.u
if(type==='Transfer'&&u===last.u){$('#issue').textContent='Choose another unit.';return}
if(type==='Clock in')return clockInChecks({i:who,t,u,type})
D.events.push({i:who,t,u,type});persist(db.staff[who].n+' · '+type+' '+tm(t))}
function historyView(){return '<section style="margin-top:20px">'+(db.log.map((m,i)=>'<div class=list>'+esc(m)+(db.audit[i]?'<br><small>'+new Date(db.audit[i].at).toLocaleString()+' · '+esc(db.name)+'</small>':'')+'</div>').join('')||'<p class=pad>No changes yet.</p>')+'</section>'}
const paths={
 schedule:'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
 pulse:'M2 12h5l3-9 4 18 3-9h5',
 users:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 4q6 3 0 7 M18 15q4 1 4 6',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l4 2',
 history:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l-3 3',
 graph:'M4 20V10 M12 20V4 M20 20V8',
 home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 collapse:'M3 4h18v16H3z M9 4v16',menu:'M3 6h18 M3 12h18 M3 18h18',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2 M12 21v2 M1 12h2 M21 12h2 M4 4l1 1 M19 19l1 1 M4 20l1-1 M19 5l1-1',
 moon:'M21 14A10 10 0 0 1 10 3a9.4 9.4 0 1 0 11 11Z',
 hospital:'M4 21V3h16v18H4 M9 21v-6h6v6 M9 9h6 M12 6v6',
 alert:'M12 3L1.8 21h20.4z M12 10v4 M12 17v.2',
 chevron:'M8 10l4 4 4-4',arrow:'M4 12h16 M14 6l6 6-6 6',
 swap:'M3 7h18l-4-4 M21 17H3l4 4'
}
const icon=k=>`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
tabs.push('Dashboard')
for(const r of roles)r[2].unshift(7)
const navIcons=['schedule','pulse','users','clock','history','graph','schedule','home']
function go(i){
  if(i===8||i===9){
    if(tab!==8&&tab!==9)period=monday(date)
  }

  tab=i
  document.body.classList.remove('drawer')
  render()
  window.scrollTo(0,0)
}
function toggleView(cls){
  let on=document.body.classList.toggle(cls)
  try{localStorage.setItem(K+'.'+cls,String(on))}catch{}
  shell()
}
for(const c of ['compact','night'])try{document.body.classList.toggle(c,localStorage.getItem(K+'.'+c)==='true')}catch{}
function shell(){
  const name=roles[role][0]??db.staff[selfId].n
  const compact=document.body.classList.contains('compact')
  const night=document.body.classList.contains('night')
  $('#identity').innerHTML=`<span class=avatar>${esc(name.split(' ').map(x=>x[0]).join('').slice(0,2))}</span><span class=details>${esc(name)}<small>${roles[role][1]}</small></span>${icon('chevron')}`
  const item=i=>`<button title="${tabs[i]}" aria-label="${tabs[i]}" ${tab===i?'aria-current="page" class="on"':''} onclick="go(${i})">${icon(navIcons[i])}<span>${tabs[i]}${i===15&&attention().length?' ('+attention().length+')':''}${(i===10||i===11)&&pending().length?' ('+pending().length+')':''}</span></button>`
  $('nav').innerHTML=roles[role][2].map((i,j)=>(!j?'<label>Workspace</label>':i===2||i===3&&!roles[role][2].includes(2)?'<label>Workforce</label>':'')+item(i)).join('')
  $('#dock').innerHTML=roles[role][2].slice(0,3).map(item).join('')+`<button onclick="document.body.classList.toggle('drawer')">${icon('menu')}More</button>`
  $('#tools').innerHTML=`<button class=collapse aria-label="${compact?'Expand':'Collapse'} sidebar" onclick="toggleView('compact')">${icon('collapse')}</button><button class=hamburger aria-label="Navigation" onclick="document.body.classList.toggle('drawer')">${icon('menu')}</button><div class=facility>${icon('hospital')}<select aria-label="Hospital" onchange="navigateSite(+this.value)">${network.sites.map((h,i)=>opt(i,h.name,site)).join('')}</select></div><span class="right demo">Demo</span><button aria-label="Switch color theme" onclick="toggleView('night')">${icon(night?'sun':'moon')}</button>`
}
const pageNames=['Staffing command center','Unit planning','Charge nurse dashboard','Hospital operations','My day','Nursing overview']
function dashboard(){
  if(role===4){
    let ev=D.events.filter(e=>e.i===selfId).at(-1)
    return `<section class="hero pad"><small>${esc(db.staff[selfId].n)} · Registered nurse</small><h2>${ev?ev.type+' · '+tm(ev.t):'No punches recorded'}</h2><button class=primary onclick="go(3)">${icon('clock')} Open time clock</button></section>${mySchedule()}<h2 class=next>Next scheduled shifts</h2><section>${Array.from({length:42},(_,i)=>plus(date,i+1)).filter(d=>readDay(d).s.some(x=>x.i===selfId)).slice(0,4).map(d=>`<button class="list wide" onclick="date='${d}';render()">${d} ${icon('arrow')}</button>`).join('')||'<p class=pad>No later shifts saved in this browser.</p>'}</section>`
  }
  const groups=D.acu.map((_,u)=>gaps(u)),miss=groups.flat(),short=amount(miss)
  const total=D.s.reduce((n,x)=>n+x.b-x.a,0)
  const stats=[
    ['users','Scheduled RNs',new Set(D.s.map(x=>x.i)).size,'Across all units'],
    ['pulse','Patient census',D.acu.reduce((n,a,u)=>n+caseCount(u),0),'At '+tm(atMinute)],
    ['clock','Scheduled hours',+(total/60).toFixed(1),'Includes transfers'],
    ['alert','Uncovered time',+(short/60).toFixed(2),short+' RN-minutes']
  ]
  const focus=D.acu.map((_,i)=>i).sort((a,b)=>role===2?b===1?1:a===1?-1:0:role===1?a-b:amount(groups[b])-amount(groups[a]))
  return `<div class=metrics>${stats.map(([k,title,v,h],i)=>`<section><div class=row>${title}<span class="right glyph g${i}">${icon(k)}</span></div><b>${v}${i>=2?'<small> h</small>':''}</b><small>${h}</small></section>`).join('')}</div>
  ${clinicalReview()}<div class=panels><section><div class="pad row"><h2>Unit coverage</h2><small class=right>07:00 – 07:00 +1</small></div>
  ${D.acu.map(([c],u)=>{
    const needed=Array.from({length:1440},(_,i)=>required(u,i+420)).reduce((a,b)=>a+b,0)
    const m=amount(groups[u]),pc=needed?100*(1-m/needed):0
    return `<div class=coverage style="${css(u)}"><div class=row><b>${dot(u)}${U[u]}</b><small>${c} patients</small><b class=right>${needed?+(Math.floor(pc*10)/10)+'%':'No demand'}</b></div><div class=meter><div style="width:${pc}%"></div></div><small>${m?m+' RN-min short':'No projected shortage'}</small></div>`
  }).join('')}<div class="list row"><small>Share of required RN-minutes scheduled</small></div></section>
  <section><div class="pad row"><h2>Coverage gaps</h2><span class="right badge ${short?'warn':''}">${miss.length} open</span></div>
  ${focus.flatMap(u=>groups[u].map(x=>`<div class=list><b>${U[u]}</b><p>${tm(x.a)} – ${tm(x.b)} · ${x.n} RN short</p>${role===2?`<button onclick="newJob(${u},${x.a},${x.b})">Request coverage</button>`:''}${[0,1,3].includes(role)?`<button class=primary onclick="edit(-1,${u},${x.a},${x.b})">Fill gap ${icon('arrow')}</button>`:''}</div>`)).join('')||'<p class=pad>All projected needs are covered.</p>'}
  <div class=list><button class=link onclick="go(${roles[role][2][1]})">${['Open schedule','Plan shifts','Review acuity','Review hospital','My schedule','View breakdown'][role]} ${icon('arrow')}</button></div></section></div>
  <section class=next><div class="pad row"><h2>${role===2?'Unit workload':'Staffing timeline'}</h2><small class=right>15-minute intervals · Orange indicates a gap</small></div>
  ${D.acu.map((_,u)=>`<div class="list mini" style="${css(u)}"><b>${U[u]}</b><div class=strip>${Array.from({length:96},(_,i)=>`<i title="${tm(420+i*15)} · ${count(u,420+i*15)} scheduled" class="${groups[u].some(x=>x.a<435+i*15&&x.b>420+i*15)?'short':''}"></i>`).join('')}</div></div>`).join('')}
  <div class="list mini"><span></span><div class=times>${[7,11,15,19,23,3,7].map(h=>`<small>${pad(h)}:00</small>`).join('')}</div></div></section>`
}

document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('drawer')})
// Planning shares the daily board's assignments and acuity rules.
tabs.push('Six-week calendar','Shift marketplace','Approvals','My requests')
navIcons.push('schedule','swap','history','history')
for(const id of [0,1])roles[id][2].splice(2,0,8,9,10)
roles[4][2].push(8,9,11)
const todayKey=()=>new Date().toLocaleDateString('sv-SE')
function plus(d,n){
  const dt=new Date(d+'T12:00:00')
  dt.setDate(dt.getDate()+n)
  return dt.toLocaleDateString('sv-SE')
}
const pretty=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
const monday=d=>plus(d,-((new Date(d+'T12:00:00').getDay()+6)%7))
let period=monday(date),filterUnit=-1,filterStaff=-1,availableOnly=true,queueFilter='All'
const dates=()=>Array.from({length:42},(_,i)=>plus(period,i))
function sample(d){
  const regular=d===db.anchor||[1,3,5].includes(new Date(d+'T12:00:00').getDay())
  const s=Array.from({length:12},(_,i)=>({i:i===0&&!regular?12:i,u:i<5?0:i<9?1:2,a:420,b:1140}))
  // Vary unvisited dates without replacing saved rosters or the initial float scenario.
  if(d!==db.anchor){
    const weekday=new Date(d+'T12:00:00').getDay()
    if(weekday===1||weekday===3)s.push({i:13,u:1,a:660,b:weekday===1?1140:900})
    if(weekday===5)s[9].b=900
    if(weekday===0)s[3].a=540
  }
  return expandDay({s:s.filter(x=>db.staff[x.i].skills.includes(x.u)),acu:[[16,4,4,900],[13,4,4,660],[10,2,3,1140]],events:[]},d,db)
}
function readDay(d){const day=db.d[d]??sample(d);credentialDays.set(day,d);return day}
const visibleRequests=()=>db.requests.filter(r=>role!==4||r.employeeId===db.staff[selfId].id)
const pending=()=>visibleRequests().filter(r=>r.status==='Pending')
function openings(d){
  const day=readDay(d)
  return day.acu.flatMap((_,u)=>filterUnit<0||u===filterUnit?gaps(u,day.s,day).map(g=>({...g,d})):[])
}
function periodBar(){
  return `<section class="planbar row pad">
    <button aria-label="Previous six weeks" onclick="period=plus(period,-42);render()">‹</button>
    <button onclick="period=monday(todayKey());render()">Today</button>
    <button aria-label="Next six weeks" onclick="period=plus(period,42);render()">›</button>
    <b>${pretty(period)} – ${pretty(plus(period,41))}</b>
    <select class=right aria-label="Planning unit" onchange="filterUnit=+this.value;render()">${opt(-1,'All units',filterUnit)+units(filterUnit)}</select>
    ${role!==4&&tab===8?`<select aria-label="Roster nurse" onchange="filterStaff=+this.value;render()">${opt(-1,'All nurses',filterStaff)+staff(filterStaff)}</select>`:''}
    </section>`
}
function daily(d,u=-1){
  date=d;unit=u;go(role===4?6:0)
}
function calendar(){
  const self=role===4,personId=self?selfId:filterStaff
  return periodBar()+`<div class="row pad"><b>${personId<0?'Master schedule':esc(db.staff[personId].n)}</b>
    <small>${self?'Select a day to request hours or review assignments.':'Select any date to review coverage or edit the daily roster.'}</small>
    <button class="right link" onclick="go(9)">Browse openings →</button></div>
    <section class=cal>${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=>'<b>'+x+'</b>').join('')}
    ${dates().map(d=>{
      const shifts=readDay(d).s.filter(x=>(filterUnit<0||x.u===filterUnit)&&(personId<0||x.i===personId)).sort((x,y)=>x.a-y.a)
      const missing=amount(openings(d))
      const pend=pending().some(x=>x.d===d&&(filterUnit<0||x.u===filterUnit)&&(personId<0||x.employeeId===db.staff[personId].id))
      const n=new Set(shifts.map(x=>x.i)).size
      const label=personId<0?n+' RNs':shifts.length?shifts.map(x=>`<span style="${css(x.u)}">${dot(x.u)}${tm(x.a)}–${tm(x.b)}</span>`).join(''):'Off'
      return `<button class="calday ${d===todayKey()?'today':''}" aria-label="${pretty(d)}" onclick="inspectDay('${d}')">
      <b>${+d.slice(-2)===1||d===period?pretty(d).split(',')[0]:+d.slice(-2)}${pend?' •':''}</b>
      <span>${label}</span>
      ${pend?'<small>Pending</small>':missing?`<small class=shortage>${+(missing/60).toFixed(2)}h open</small>`:'<small>Covered</small>'}</button>`
    }).join('')}</section>
    <p>Open hours are total uncovered RN-hours for the selected units. Pending requests do not count toward coverage.</p>`
}
function inspectDay(d){
  const shifts=readDay(d).s.filter(x=>(role===4?x.i===selfId:filterStaff<0||x.i===filterStaff)&&(filterUnit<0||filterUnit===x.u))
  const rows=openings(d)
  modal(pretty(d),`<h3>Open coverage</h3>${rows.map(x=>`<p>${U[x.u]} · ${tm(x.a)}–${tm(x.b)} · ${x.n} RN needed</p>`).join('')||'<p>Covered</p>'}
  <h3>${role===4?'My assignments':'Daily roster'}</h3>${shifts.map(x=>`<p>${esc(db.staff[x.i].n)} · ${U[x.u]} · ${tm(x.a)}–${tm(x.b)}</p>`).join('')||'<p>No shifts in this view.</p>'}`,
  ()=>{dlg.close();daily(d,filterUnit)},role===4?'My schedule':'Edit daily roster',
  role===4?`<button type=button onclick="dlg.close();requestForm('${d}',${rows[0]?.u??Math.max(0,filterUnit)},${rows[0]?.a??420},${rows[0]?.b??1140})">Request shift</button>`:'')
}
function conflicts(r){
  return readDay(r.d).s.some(x=>x.i===(r.employeeId?staffIndex(r):selfId)&&x.a<r.b&&x.b>r.a)
}
function invalid(r){
  if(!r.d||r.d<todayKey())return 'Choose today or a future date.'
  if(!(r.a>=420&&r.b<=1860&&r.a<r.b))return 'Choose a valid interval inside the 07:00–07:00 staffing day.'
  const issue=credentialIssue(db.staff[staffIndex(r)],r.u,r.d,r.b);if(issue)return issue
  if(reliefBusy(readDay(r.d),db.staff[staffIndex(r)].id,r.a,r.b)||conflicts(r))return 'This overlaps an existing assignment.'
  const day=readDay(r.d)
  if(r.pickup){
    for(let t=r.a;t<r.b;t++)if(count(r.u,t,day.s,day)>=required(r.u,t,day))return 'This interval is no longer fully open. Review current coverage.'
  }
  return ''
}
function requestForm(d,u,a,b,pickup=false){
  if(role!==4)return
  modal(pickup?'Request pickup':'Self-schedule',`<p>${esc(db.staff[selfId].n)} · RN</p>
    ${pickup?`<b>${pretty(d)} · ${U[u]}</b><p>Choose all or part of ${tm(a)}–${tm(b)}.</p>`:
    `<label>Date<input type=date required name=d min="${todayKey()}" value="${d}"></label>${sel('Unit','u',units(u))}`}
    ${presetSelect}<p>07:00 to 07:00 next day. Times before 07:00 fall on the following date.</p><div class=pair>${time('Start','a',a)+time('End','b',b)}</div>
    <label>Note (optional)<input name=note maxlength=150 placeholder="Scheduling preference"></label>
    <p>${pickup?'Unfilled time will stay open.':'You can request hours even if coverage is already met.'} A manager or staffing coordinator must approve before the shift is scheduled.</p>`,v=>{
      const r={employeeId:db.staff[selfId].id,id:encoded(randomBytes()),d:v.d||d,u:pickup?u:+v.u,a:min(v.a),b:timeEnd(v.b),note:v.note.trim(),pickup,status:'Pending'}
      if(pickup&&(r.a<a||r.b>b))return 'Stay inside the posted interval.'
      const error=invalid(r)
      if(error)return error
      if(pending().some(x=>x.d===r.d&&x.a<r.b&&x.b>r.a))return 'A pending request overlaps. Withdraw it first in My requests.'
      db.requests.unshift(r);date=r.d;tab=11;queueFilter='All'
      persist('Requested '+U[r.u]+' '+tm(r.a)+'–'+tm(r.b))
    },'Submit request')
}
function market(){
  const self=role===4
  const rows=dates().filter(d=>d>=todayKey()).flatMap(openings).filter(r=>!self||!availableOnly||(!conflicts(r)&&!credentialIssue(db.staff[selfId],r.u,r.d,r.b)))
  return periodBar()+`<div class="row pad"><b>${rows.length} open intervals</b><small>From scheduled staffing gaps · 24 hours</small>
    ${self?`<label class=right><input type=checkbox ${availableOnly?'checked':''} onchange="availableOnly=this.checked;render()"> Qualified &amp; free for full interval</label>`:''}</div>
    <div class=offers>${rows.map(r=>{
      const {u,d,a,b}=r
      return `<section class=pad style="${css(u)}"><div class=row><b>${dot(u)}${U[u]}</b><span class="right badge warn">${r.n} RN needed</span></div>
      <p>${pretty(d)} · ${new Date(d+'T12:00:00').toLocaleDateString('en-US',{weekday:'long'})}</p><h2>${tm(a)} – ${tm(b)}</h2>
      <p>${+((b-a)/60).toFixed(2)} hours · Partial pickup allowed</p>
      ${self?`<button class=primary onclick="requestForm('${d}',${u},${a},${b},true)">Request pickup</button>`:`<button onclick="daily('${d}',${u})">Review roster</button>`}</section>`
    }).join('')||'<section class=pad>No matching openings. Change the period or filters.</section>'}</div>`
}
function inbox(){
  const self=role===4
  const rows=visibleRequests().filter(r=>queueFilter==='All'||r.status===queueFilter).sort((a,b)=>Number(b.status==='Pending')-Number(a.status==='Pending'))
  return `<section class="planbar row pad"><b>${pending().length} pending</b><small>${db.name}</small>
  <select class=right aria-label="Request status" onchange="queueFilter=this.value;render()">${['All','Pending','Approved','Declined','Withdrawn'].map(x=>opt(x,x,queueFilter)).join('')}</select></section>
  <section class=next>${rows.map(r=>{
    const fresh=r.status==='Pending',error=fresh?invalid(r):''
    return `<div class=list><div class=row><b>${esc(db.staff[staffIndex(r)].n)} · ${pretty(r.d)} · ${U[r.u]}</b><span class="badge ${fresh?'warn':''}">${r.status}</span>
    <small>${r.pickup?'Marketplace pickup':'Self-scheduling'}</small></div><p>${tm(r.a)} – ${tm(r.b)} · ${+((r.b-r.a)/60).toFixed(2)} hours ${r.note?' · '+esc(r.note):''}</p>
    ${r.by?`<p>${esc(r.by)} ${esc(r.reason||'')}</p>`:''}
    ${error?`<p class=danger>${error}</p>`:''}
    <div class=row>${fresh?(self?`<button onclick="decide('${r.id}','Withdrawn')">Withdraw</button>`:`<button class=primary ${error?'disabled':''} onclick="decide('${r.id}','Approved')">Approve</button><button onclick="decide('${r.id}','Declined')">Decline</button>`):''}
    <button class=link onclick="daily('${r.d}',${r.u})">View schedule →</button></div></div>`
  }).join('')||'<p class=pad>No requests here. Use the Staff Nurse role to submit a request from the calendar or marketplace.</p>'}</section>`
}
function decide(id,status){
  const r=visibleRequests().find(x=>x.id===id)
  if(!r||r.status!=='Pending'||(status==='Withdrawn'?role!==4:![0,1].includes(role)))return
  const approve=status==='Approved',day=readDay(r.d)
  let extra=0
  for(let t=r.a;t<r.b;t++)if(count(r.u,t,day.s,day)>=required(r.u,t,day))extra++
  modal(approve?'Approve request':status==='Declined'?'Decline request':'Withdraw request',`<p>${esc(db.staff[staffIndex(r)].n)} · ${U[r.u]}</p><b>${pretty(r.d)} · ${tm(r.a)}–${tm(r.b)}</b>
    ${approve?`<p>${r.b-r.a-extra} minutes fill a gap. ${extra} minutes add coverage above demand.</p>`:''}
    ${status==='Declined'?'<label>Reason<input required name=reason maxlength=150></label>':''}`,v=>{
      if(r.status!=='Pending')return 'Already resolved.'
      if(approve){
        const error=invalid(r)
        if(error)return error
        db.d[r.d]??=day
        db.d[r.d].s.push({i:staffIndex(r),u:r.u,a:r.a,b:r.b,requestId:r.id})
      }
      r.status=status;r.by=identity(role);r.reason=v.reason?.trim()||''
      date=r.d
      persist(status+' · '+U[r.u]+' '+tm(r.a)+'–'+tm(r.b))
    },'Confirm')
}
