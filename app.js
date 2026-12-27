
const $=x=>document.querySelector(x),dlg=$('dialog'),K='shiftline.demo.3',U=['Telemetry','Stepdown','Med-Surg','Transit'],colors=['#127d72','#425fc1','#8050ad','#68758c'],bg=['#d7f3ed','#e1e9ff','#eee2fa','#dce1e8'],css=u=>`--c:${u===8?'#68758c':colors[u%3]};--bg:${u===8?'#dce1e8':bg[u%3]}`,dot=u=>`<i class=dot style="${css(u)}"></i>`,pad=x=>String(x).padStart(2,'0'),wall=n=>pad(Math.floor(n/60)%24)+':'+pad(n%60),tm=n=>wall(n)+(n>=1440?' +1':''),min=s=>s?+s.slice(0,2)*60 + +s.slice(3)+(s<'07:00'?1440:0):NaN,esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),tabs=['Schedule','Acuity','Nurses','Time clock','Activity']
function seed(){return {staff:['Maya Chen','James Wilson','Aisha Patel','Noah Lee','Sofia Rivera','Elena Ortiz','Eli Martin','Grace Kim','Liam Carter','Anna Ford','Ben Park','Jade Lewis','Owen Cruz','Rosa Diaz','Amir Shah'].map((n,i)=>({n,skills:i===0||i>=12?[0,1,2]:i<5?[0]:i<9?[1]:[2,0]})),d:{},log:[]}}
let db=seed(),saved=true,tab=0,unit=-1,date=new Date().toLocaleDateString('sv-SE'),D,timer
function day(){
  db.requests??=[]
  db.anchor??=todayKey()
  D=db.d[date]??=sample(date)
}
function persist(msg,verifyCommit=false){
  reconcilePlans()
  if(msg)saveAudit(msg)
  saveNetwork(verifyCommit)
  dlg.close()
  if(verifyCommit&&storeDB){
    writeQueue.then(async()=>{
      if(failed){
        $('#toast').hidden=true
        await restoreSavedNetwork()
      }else finish()
    })
  }else finish()

  function finish(){
    render()
    if(!msg)return
    $('#toast').hidden=false
    $('#toast').textContent=msg
    clearTimeout(timer)
    timer=setTimeout(()=>$('#toast').hidden=true,2500)
  }
}
const opt=(v,t,k)=>`<option value="${v}" ${v==k?'selected':''}>${esc(t)}</option>`,units=k=>db.units.map(x=>x.name).map((n,i)=>opt(i,n,k)).join(''),staff=k=>db.staff.map((p,i)=>opt(i,p.n+' · '+p.id,k)).join(''),person=i=>`<div class=person><span class=avatar>${esc(db.staff[i].n.split(' ').map(x=>x[0]).join('').slice(0,2))}</span><div><b>${esc(db.staff[i].n)}</b><br><small>RN · ${db.staff[i].kind==='Float pool'?'Float pool':U[db.staff[i].skills[0]]}</small></div></div>`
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
  reportSnapshot=''
  document.body.classList.remove('drawer')
  queueFilter='All';filterUnit=-1;filterStaff=-1
  cardSearch='';cardFilter='All';breakFilter="All";role=id
  tab=roles[id][2][0]
  unit=id===1?0:id===2?1:-1
  timeClock.selectEmployee(selfId)
  try{localStorage.setItem(K+'.role',String(id))}catch{}
  render()
}
function identity(i){return (roles[i][0]??db.staff[selfId].n)+' — '+roles[i][1]}
function render(){
day()
$('#persona').innerHTML=roles.map((_,i)=>opt(i,identity(i),role)).join('')
shell()
$('main').innerHTML=`<div class=row><div><h1>${[roles[role][3],'Census & acuity','Nursing team','Virtual time clock','Change history',roles[role][3],'My schedule',pageNames[role],tabs[8],tabs[9],tabs[10],tabs[11],tabs[12],tabs[13],tabs[14],tabs[15],tabs[16],tabs[17],tabs[18],tabs[19],tabs[20],tabs[21],tabs[22],tabs[23],tabs[24],tabs[25],tabs[26],tabs[27],tabs[28],tabs[29]][tab]}</h1><small>${tab===4||tab===10||tab===11||tab===12?'All dates':'07:00 – 07:00 next day · +1 means tomorrow'}</small></div><div class="row right">${tab===7&&role===0?'<button onclick="go(12)">Hospital network</button>':''}${tab===7&&role===2?'<button class=primary onclick="go(1)">Update acuity</button><button onclick="go(14)">Patient assignments</button>':''}${tab>=8&&tab<=11&&role===4?'<button class=primary onclick="requestForm(dates().find(d=>d>=todayKey()&&!readDay(d).s.some(x=>x.i===selfId))||todayKey(),1,660,900)">＋ Request shift</button>':''}${tab!==4&&tab<8||tab>=13?`<input aria-label="Schedule date" type=date value="${date}" onchange="if(this.value){date=this.value;reportSnapshot='';render()}">`:''}${(!tab&&role!==2||tab===7&&[0,1,3].includes(role))?(role===1?'':'<button onclick="floatForm()">⇄ &nbsp; Float nurse</button>')+'<button class=primary onclick="edit()">＋ Add shift</button>':tab===2?'<button class=primary onclick="profile()">＋ Add nurse</button>':''}</div></div>${role===4?`<div class="next row"><b>Demo employee</b><select aria-label="Demo employee" onchange="selfId=+this.value;switchRole(4)">${staff(selfId)}</select></div>`:''}${tab===7?commandLink()+jobNotice()+breakNotice()+overrunNotice()+publicationAlerts()+calloutAlerts()+safeguardAlerts()+incidentNotifications()+staffingAdjustmentNotice()+([0,1,3,4].includes(role)?'<button class="link next" onclick="go(21)">Leave &amp; swaps →</button>':''):""}${tab===7&&[0,1,4].includes(role)?`<section class="planbar row pad"><button class=link onclick="go(8)">${icon('schedule')} Six-week calendar</button><button class=link onclick="go(9)">Shift marketplace</button><button class="right link" onclick="go(${role===4?11:10})">${role===4?'My requests':'Approvals'} · ${pending().length} pending</button></section>`:''}${tab<2||tab===5?cards():''}${[schedule,acuity,directory,timeClock.view,historyView,overview,mySchedule,dashboard,calendar,market,inbox,inbox,hospitalBoard,clinicalCensus,assignments,jobBoard,breaksBoard,commandBoard,laborBoard,credentialBoard,demandBoard,workforceBoard,rosterPublicationBoard,calloutBoard,liveBoard,safeguardsBoard,incidentBoard,payrollBoard,operationsReportBoard,hospitalPoliciesBoard][tab]()}<footer class=row><small>${saved?'● Local browser storage':'⚠ Storage unavailable · session only'} &nbsp; · &nbsp; Synthetic demo only &nbsp; · &nbsp; New dates start with a sample roster.</small><button class="link right" onclick="resetSite()">Reset hospital</button></footer>`
if(role!==0)$('footer button').remove()
if([1,3,5].includes(role))document.querySelectorAll('.card').forEach(c=>{c.disabled=true;c.style.cursor='default'})
if(role===2&&tab===0){
  document.querySelectorAll('.grid button').forEach(b=>{b.disabled=true;b.style.cursor='default';b.textContent=b.textContent.replace('＋ Fill ','').replace('＋ Available','Available')})
  $('.pad small').textContent='Scheduled coverage · Update demand in Acuity'
}
refreshRosterDeadline()
refreshIncidentDeadline()
}
function modal(t,html,fn,btn='Save',extra=''){
$('#submitBtn').disabled=false;$('#title').textContent=t;$('#fields').innerHTML=html;$('#err').textContent='';$('#extras').innerHTML=extra;$('#submitBtn').textContent=btn
$('form').onsubmit=e=>{e.preventDefault();let msg=fn(Object.fromEntries(new FormData(e.target)));if(msg)$('#err').textContent=msg};dlg.showModal()}
const sel=(t,n,v)=>`<label>${t}<select required name=${n}>${v}</select></label>`,time=(t,n,v)=>`<label>${t}<input type=time required name=${n} value="${wall(v)}"></label>`
function acuity(){return `<section class=pad><h2>Illustrative workload model</h2><button class=link onclick="go(25)">Staffing safeguards</button><p>Unit defaults apply until patient assessments are saved. Individual scores replace the default. Dedicated assignments reserve a separate RN. Each patient contributes ${baselinePoints(false)} base points. During the selected window, each high-acuity patient contributes ${baselinePoints(true)} points. Divide points by ${db.points||4}, round up and apply the minimum floor.</p>${D.acu.map(([c,h,f,e],u)=>`<div class="row list"><b>${U[u]}</b> ${D.care?.[u]?'Individual assessments':h+' high acuity · '+(higherAcuityAfter(u)?tm(e)+'–07:00':'07:00–'+tm(e))} · Floor ${f}<button class=right onclick="acu(${u})">Edit demand</button></div>`).join('')}<p>Training example only. Orange segments indicate a projected shortage within a 15-minute interval. Clinical assignments and real staffing rules are outside this model.</p></section>`}
function acu(u){
if(D.care?.[u]){
  if(!mayPlan()){openWard(u);return}
  modal('Individual acuity',`<p>${U[u]} uses patient assessments for this staffing date. Update census and workload on Patient assignments.</p><label>Minimum RNs<input name=f type=number min=0 max=100 required value="${D.acu[u][2]}"></label>`,v=>{D.acu[u][2]=+v.f;persist('Updated unit floor')},'Save floor',`<button type=button onclick="dlg.close();openWard(${u})">Assignments</button>`)
  return
}
let [c,h,f,e]=D.acu[u];modal(U[u]+' demand',['Census','High-acuity patients','Minimum RNs'].map((t,i)=>`<label>${t}<input type=number min=0 max=100 required name=n${i} value="${[c,h,f][i]}"></label>`).join('')+time(higherAcuityAfter(u)?'Higher workload starts':'Higher workload ends','e',e)+'<p>One RN per ${db.points||4} workload points, rounded up. Each high-acuity patient adds ${baselinePoints(true)-baselinePoints(false)} points during the higher workload window.</p>',v=>{if(+v.n1>+v.n0)return 'High-acuity count exceeds census.';D.acu[u]=[+v.n0,+v.n1,+v.n2,min(v.e)];persist(U[u]+' demand updated')})}
function team(){return '<section style="margin-top:20px">'+db.staff.map((p,i)=>`<div class="row list employee">${person(i)}<small>${p.id} · ${p.kind}</small><span class=right>${p.skills.map(u=>U[u]).join(' · ')}</span><button onclick="profile(${i})">Edit</button></div>`).join('')+'</section>'}
function profile(i=db.staff.length){let p=db.staff[i]||{n:'',skills:[0]};modal('RN profile',sel('Employment type','kind',classes.map(k=>opt(k,k,p.kind)).join(''))+
  (canApproveWork()?sel('Bargaining unit','bargainingUnit',opt('none','Unassigned',p.bargainingUnit??'none')+
    opt(sampleBargainingUnit,'Sample RN bargaining unit',p.bargainingUnit)):'')+priorityProfile(p)+`<label>Demo name<input required maxlength=32 name=n value="${esc(p.n)}"></label>Qualified units${D.acu.map((_,u)=>`<label><input type=checkbox name=u${u} ${p.skills.includes(u)?'checked':''}> ${U[u]}</label>`).join('')}`,v=>{let skills=D.acu.map((_,u)=>u).filter(u=>v['u'+u]);if(!skills.length||!v.n.trim())return 'Enter a name and one or more units.'
const priorityIssue=profilePriorityError(v,skills);if(priorityIssue)return priorityIssue
if(Object.values(db.d).some(d=>d.s.some(x=>x.i===i&&x.u<8&&!skills.includes(x.u))))return 'Existing shifts require that skill.'
if(p.id&&Object.values(db.d).some(d=>breakRows(d).some(b=>occupied(b)&&b.relief===p.id&&!skills.includes(b.u))))return 'Relief assignments require that skill.'
db.staff[i]={...(!p.id?{clinicalExpiry:{RN:null,BLS:null,ACLS:null}}:db.staff[i]),id:p.id||uuid(),kind:v.kind,n:v.n.trim(),skills}
if(canApproveWork()){
  updatePriorityProfile(db.staff[i],v)
  if(v.bargainingUnit===sampleBargainingUnit)db.staff[i].bargainingUnit=sampleBargainingUnit
  else delete db.staff[i].bargainingUnit
}
persist('RN profile saved',true)})}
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
    ${mayPlanRotations()?'<button onclick="recurringRules(false)">Rotation rules</button><button class=primary onclick="shiftDraft()">Review rotation draft</button>':''}
    ${self?'<button onclick="recurringRules(true)">Recurring availability</button>':''}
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
  <h3>${role===4?'My assignments':'Daily roster'}</h3>${shifts.map(x=>`<p>${esc(db.staff[x.i].n)} · ${U[x.u]} · ${tm(x.a)}–${tm(x.b)}${x.rotationId?' · Rotation':''}</p>`).join('')||'<p>No shifts in this view.</p>'}`,
  ()=>{dlg.close();daily(d,filterUnit)},role===4?'My schedule':'Edit daily roster',
  role===4?`<button type=button onclick="dlg.close();requestForm('${d}',${rows[0]?.u??Math.max(0,filterUnit)},${rows[0]?.a??420},${rows[0]?.b??1140})">Request shift</button>`:'')
}
function conflicts(r){
  return readDay(r.d).s.some(x=>x.i===(r.employeeId?staffIndex(r):selfId)&&x.a<r.b&&x.b>r.a)
}
function invalid(r,agreement){
  if(!r.d||r.d<todayKey())return 'Choose today or a future date.'
  if(!(r.a>=420&&r.b<=1860&&r.a<r.b))return 'Choose a valid interval inside the 07:00–07:00 staffing day.'
  const issue=credentialIssue(db.staff[staffIndex(r)],r.u,r.d,r.b);if(issue)return issue
  const availability=workforceConflict(r.employeeId,r.d,r.a,r.b);if(availability)return availability
  if(reliefBusy(readDay(r.d),r.employeeId,r.a,r.b)||conflicts(r))return 'This overlaps an existing assignment.'
  if(pendingOffer(r.employeeId,r.d,r.a,r.b))return 'Conflicting staffing offer.'
  const day=readDay(r.d)
  if(r.pickup){
    let openUntil=r.a
    for(const g of gaps(r.u,day.s,day))if(g.a<=openUntil)openUntil=Math.max(openUntil,g.b)
    if(openUntil<r.b)return 'This interval is no longer fully open. Review current coverage.'
  }
  return cbaBlock(agreement) || assessShift(r.d,{i:staffIndex(r),u:r.u,a:r.a,b:r.b}).blocks.join(' ')
}
function requestForm(d,u,a,b,pickup=false){
  if(role!==4)return
  modal(pickup?'Request pickup':'Self-schedule',`<p>${esc(db.staff[selfId].n)} · RN</p>
    ${pickup?`<b>${pretty(d)} · ${U[u]}</b><p>Choose all or part of ${tm(a)}–${tm(b)}.</p>`:
    `<label>Date<input type=date required name=d min="${todayKey()}" value="${d}"></label>${sel('Unit','u',units(u))}`}
    ${presetSelect}<p>07:00 to 07:00 next day. Times before 07:00 fall on the following date.</p><div class=pair>${time('Start','a',a)+time('End','b',b)}</div>
    ${pickup?'<div id=pickup-agreement aria-live=polite></div>':''}
    <label>Note (optional)<input name=note maxlength=150 placeholder="Scheduling preference"></label>
    <p>${pickup?'Unfilled time will stay open.':'You can request hours even if coverage is already met.'} A manager or staffing coordinator must approve before the shift is scheduled.</p>`,v=>{
      const r={employeeId:db.staff[selfId].id,id:uuid(),d:v.d||d,u:pickup?u:+v.u,a:min(v.a),b:timeEnd(v.b),note:v.note.trim(),pickup,status:'Pending'}
      if(pickup&&(r.a<a||r.b>b))return 'Stay inside the posted interval.'
      const agreement=pickupAgreement(r),error=invalid(r,agreement)
      if(error)return error
      if(pending().some(x=>x.d===r.d&&x.a<r.b&&x.b>r.a))return 'A pending request overlaps. Withdraw it first in My requests.'
      if(agreement)r.cbaAtRequest=agreement
      db.requests.unshift(r);date=r.d;tab=11;queueFilter='All'
      persist('Requested '+U[r.u]+' '+tm(r.a)+'–'+tm(r.b),Boolean(agreement))
    },'Submit request')
  if(pickup){
    const fields=$('#fields'),form=$('form')
    const preview=()=>$('#pickup-agreement').innerHTML=cbaSummary(pickupAgreement({
      pickup:true,employeeId:db.staff[selfId].id,d,u,a:min(form.elements.a.value),b:timeEnd(form.elements.b.value)
    }))
    fields.addEventListener('input',preview)
    fields.addEventListener('change',preview)
    dlg.addEventListener('close',()=>{
      fields.removeEventListener('input',preview)
      fields.removeEventListener('change',preview)
    },{once:true})
    preview()
  }
}
function market(){
  const self=role===4
  const rows=dates().filter(d=>d>=todayKey()).flatMap(openings).filter(r=>!self||!availableOnly||(!conflicts(r)&&!credentialIssue(db.staff[selfId],r.u,r.d,r.b)&&!workforceConflict(db.staff[selfId].id,r.d,r.a,r.b)&&!reliefBusy(readDay(r.d),db.staff[selfId].id,r.a,r.b)&&!pendingOffer(db.staff[selfId].id,r.d,r.a,r.b)&&!assessShift(r.d,{...r,i:selfId}).blocks.length&&
    !cbaBlock(pickupAgreement({...r,employeeId:db.staff[selfId].id,pickup:true}))))
  return periodBar()+`<div class="row pad"><b>${rows.length} open intervals</b><small>From scheduled staffing gaps · 24 hours</small>
    ${self?`<label class=right><input type=checkbox ${availableOnly?'checked':''} onchange="availableOnly=this.checked;render()"> Qualified &amp; free for full interval</label><small>Clear to see partial pickup options.</small>`:''}</div>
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
    const fresh=r.status==='Pending'
    const agreement=fresh?pickupAgreement(r):Object.hasOwn(r,'cbaAtApproval')?r.cbaAtApproval:r.cbaAtRequest
    const error=fresh?invalid(r,agreement):''
    const review=fresh&&!error?assessShift(r.d,{i:staffIndex(r),u:r.u,a:r.a,b:r.b}):null
    const priority=!self&&fresh&&!error?pickupPriority(r):r.priorityDecision
    const needsManager=(review?.items.length||cbaNeedsManager(agreement))&&!canApproveWork()
    return `<div class=list><div class=row><b>${esc(db.staff[staffIndex(r)].n)} · ${pretty(r.d)} · ${U[r.u]}</b><span class="badge ${fresh?'warn':''}">${r.status}</span>
    <small>${r.pickup?'Marketplace pickup':'Self-scheduling'}</small></div><p>${tm(r.a)} – ${tm(r.b)} · ${+((r.b-r.a)/60).toFixed(2)} hours ${r.note?' · '+esc(r.note):''}</p>
    ${r.by?`<p>${esc(r.by)} ${esc(r.reason||'')}</p>`:''}
    ${r.workApproval?`<p>Work-limit exception · Policy ${r.workApproval.version} · ${esc(r.workApproval.reason)}</p>`:''}
    ${prioritySummary(priority)}
    ${cbaSummary(agreement,fresh?'Current CBA review':'Recorded CBA review')}
    ${r.cbaAtApproval===null?'<p>The request was covered by a CBA at submission. No sample unit agreement applied at approval.</p>':''}
    ${r.cbaApproval?`<p>CBA overtime approved · ${esc(r.cbaApproval.actor)} · ${esc(r.cbaApproval.reason)}</p>`:''}
    ${error&&error!==cbaBlock(agreement)?`<p class=danger>${esc(error)}</p>`:workSummary(review)}
    ${needsManager&&!self?'<p>Routed to Nurse Manager for exception approval.</p>':''}
    <div class=row>${fresh?(self?`<button onclick="decide('${r.id}','Withdrawn')">Withdraw</button>`:`<button class=primary ${error||needsManager||priorityDenied(priority)?'disabled':''} onclick="decide('${r.id}','Approved')">Approve</button><button onclick="decide('${r.id}','Declined')">Decline</button>`):''}
    <button class=link onclick="daily('${r.d}',${r.u})">View schedule →</button></div></div>`
  }).join('')||'<p class=pad>No requests here. Use the Staff Nurse role to submit a request from the calendar or marketplace.</p>'}</section>`
}
function decide(id,status){
  const r=visibleRequests().find(x=>x.id===id)
  if(failed||!r||r.status!=='Pending'||(status==='Withdrawn'?role!==4:![0,1].includes(role)))return
  const approve=status==='Approved',day=readDay(r.d)
  const shift={i:staffIndex(r),u:r.u,a:r.a,b:r.b,requestId:r.id}
  const review=approve?assessShift(r.d,shift):null
  const initialPriority=approve?pickupPriority(r):null
  const initialAgreement=approve?pickupAgreement(r):null
  const gapMinutes=gaps(r.u,day.s,day).reduce((n,g)=>n+Math.max(0,Math.min(r.b,g.b)-Math.max(r.a,g.a)),0)
  const extra=r.b-r.a-gapMinutes
  modal(approve?'Approve request':status==='Declined'?'Decline request':'Withdraw request',`<p>${esc(db.staff[staffIndex(r)].n)} · ${U[r.u]}</p><b>${pretty(r.d)} · ${tm(r.a)}–${tm(r.b)}</b>
    ${approve?`<p>${r.b-r.a-extra} minutes fill a gap. ${extra} minutes add coverage above demand.</p>`:''}
    ${prioritySummary(initialPriority,true)}
    ${cbaSummary(initialAgreement)}
    ${review?workFields(review):''}
    ${approve&&canApproveWork()&&!review.items.length&&cbaNeedsManager(initialAgreement)?workReason():''}
    ${status==='Declined'?'<label>Reason<input required name=reason maxlength=150></label>':''}`,v=>{
      if(failed||r.status!=='Pending')return 'Reload to review the latest requests.'
      if(approve){
        const agreement=pickupAgreement(r),error=invalid(r,agreement)
        if(error)return error
        const priority=pickupPriority(r),issue=priorityError(initialPriority,priority,v)
        if(issue)return issue
        if(cbaNeedsManager(agreement)){
          if(!canApproveWork())return 'A Nurse Manager must approve the CBA overtime.'
          const reason=v.workReason?.trim()
          if(!reason||reason.length>150)return 'Enter a reason of 1–150 characters for the CBA overtime approval.'
        }
        const current=assessShift(r.d,shift),workError=validateWork(current,v.workReason)
        if(workError)return workError
        if(priority)r.priorityDecision=recordPriority(priority,v)
        if(current.items.length){
          r.workApproval=workApproval(current,v.workReason)
          shift.workApproval=r.workApproval
        }
        if(agreement||r.cbaAtRequest)r.cbaAtApproval=agreement
        if(cbaNeedsManager(agreement))r.cbaApproval={actor:identity(role),at:new Date().toISOString(),reason:v.workReason.trim()}
        db.d[r.d]??=day
        db.d[r.d].s.push(shift)
        if(r.pickup){
          const remaining=gaps(r.u,db.d[r.d].s,db.d[r.d])
          for(const other of db.requests.filter(x=>x!==r&&x.pickup&&x.status==='Pending'&&x.d===r.d&&x.u===r.u&&intersects(x.a,x.b,r.a,r.b))){
            if(!remaining.some(g=>intersects(g.a,g.b,other.a,other.b))){
              other.status='Declined';other.by=identity(role);other.reason='This opening has been filled.'
            }
          }
        }
      }
      r.status=status;r.by=identity(role);r.reason=v.reason?.trim()||''
      date=r.d
      persist(status+' · '+U[r.u]+' '+tm(r.a)+'–'+tm(r.b),true)
    },'Confirm')
}
