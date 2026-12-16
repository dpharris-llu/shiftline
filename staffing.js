tabs.push('Staffing requests')
navIcons.push('swap')
for(const r of roles)r[2].splice(3,0,15)
const coordinator=()=>[0,3].includes(role)
const lead=()=>[1,2].includes(role)
const closed=r=>['Confirmed','Canceled','Missed'].includes(r.state)
const jobs=()=>db.staffing||[]
const mine=r=>r.employeeId===db.staff[selfId].id
const seeJob=r=>role!==4||mine(r)
function actionable(r){
  return r.state==='Open'&&coordinator()||r.state==='Offered'&&role===4&&mine(r)||
    ['Accepted','Arriving'].includes(r.state)&&lead()
}
const attention=()=>jobs().filter(actionable)
function jobNotice(){
  const list=attention()
  return `<section class="planbar row pad"><b>Staffing requests</b><span class="badge ${list.length?'warn':''}">${list.length} awaiting you</span>
  <small>${list.length?U[list[0].u]+' · '+pretty(list[0].d)+' · '+list[0].state:'Hospital inbox · all dates'}</small>
  <button class="right link" onclick="go(15)">Open inbox →</button>${lead()?'<button class=primary onclick="newJob()">Request RN</button>':''}${latestNotice()}</section>`
}
function stepJob(r,state,action){
  r.state=state
  r.history.push({state,action,at:new Date().toISOString(),actor:identity(role),employeeId:r.employeeId})
  date=r.d;day();tab=15
  persist(db.units[r.u].name+' · '+action)
}
function newJob(u=1,a=660,b=900){
  if(!lead()&&!coordinator())return
  modal('Request one RN',`<p>${db.name} · ${pretty(date)}. Times before 07:00 fall on the following date.</p>
  ${sel('Receiving unit','u',units(u))}<div class=pair>${time('Needed from','a',a)+time('Until','b',b)}</div>
  ${sel('Priority','priority','<option>Routine</option><option>Urgent</option><option>Critical</option>')}
  ${sel('Reason','reason','<option>Increased acuity</option><option>Call-out</option><option>Break relief</option><option>New admission</option><option>Open shift</option>')}
  <p>This creates a local request. Use the role picker to respond.</p>`,v=>{
    const a=min(v.a),b=timeEnd(v.b)
    if(!(a<b))return 'End must follow start within the staffing day.'
    const r={id:uuid(),d:date,u:+v.u,unitId:db.units[+v.u].id,a,b,priority:v.priority,reason:v.reason,history:[],employeeId:null,from:null,travel:0,sourceId:null}
    db.staffing??=[]
    db.staffing.unshift(r)
    stepJob(r,'Open','Requested one RN')
  },'Submit staffing request')
}
function candidate(r,i,travel){
  const p=db.staff[i],day=db.d[r.d]
  if(!p?.skills.includes(r.u))return {error:'Missing receiving-unit competency.'}
  const overlap=day.s.filter(x=>x.i===i&&x.a<r.b&&x.b>r.a)
  const x=overlap[0]
  if(x&&(overlap.length>1||x.u===r.u||x.u===8||x.group||x.caseId||x.a>r.a||x.b<r.b))return {error:'Conflicting assignment or partial overlap.'}
  const depart=x?r.a-travel:r.a
  const back=x&&r.b<x.b?r.b+travel:r.b
  if(reliefBusy(day,p.id,depart,back)||x&&breakDuty(day,x))return {error:'Break or relief conflict.'}
  if(x&&(depart<x.a||back>x.b))return {error:'Travel exceeds the source shift.'}
  if(jobs().some(y=>y!==r&&!closed(y)&&y.employeeId===p.id&&y.d===r.d&&y.a-y.travel<back&&y.b+y.travel>depart))return {error:'Another offer is pending.'}
  if(x&&gaps(x.u,day.s.filter(y=>y!==x),day).some(g=>g.a<back&&g.b>depart))return {error:'Sending unit needs replacement coverage.'}
  return {x,depart,back}
}
function checkJob(r){
  const c=candidate(r,staffIndex(r),r.travel)
  if(c.error)return c.error
  if((c.x?.id??null)!==r.sourceId)return 'The roster changed. Return this request to staffing.'
  return ''
}
// All calculations use staffing dates and scheduled minutes.
function rankCoverage(r,travel){
  const week=Array.from({length:7},(_,k)=>readDay(plus(monday(r.d),k)))
  const totals=db.staff.map(()=>({daily:0,weekly:0}))
  for(const day of week){
    function add(i,n){
      totals[i].weekly+=n
      if(day===db.d[r.d])totals[i].daily+=n
    }
    for(const x of day.s)add(x.i,x.b-x.a)
    for(const b of breakRows(day)){
      const i=db.staff.findIndex(p=>p.id===b.relief)
      if(i>=0&&occupied(b)&&!coverageError(b,day))add(i,breakEnd(b)-b.a)
    }
  }
  const choices=[],blocked=[]
  db.staff.forEach((p,i)=>{
    const c=candidate(r,i,travel)
    if(c.error){blocked.push(esc(p.n)+' · '+c.error);return}
    const extra=c.x?0:r.b-r.a
    const weekly=totals[i].weekly+extra,daily=totals[i].daily+extra
    const ot=Math.max(0,weekly-2400)
    const source=c.x?.u
    const patients=c.x?(db.d[r.d].care?.[source]||[]).filter(x=>x.rn===p.id&&intersects(x.a,x.b,c.depart,c.back)):[]
    const handoffs=new Set(patients.map(x=>x.id)).size
    const pool=p.kind==='Float pool'
    const route=c.x?db.units[source].name+' · leave '+tm(c.depart):p.kind+' · pickup'
    choices.push({i,weekly,daily,ot,handoffs,pool,route,transfer:!!c.x})
  })
  choices.sort((a,b)=>a.ot-b.ot||a.handoffs-b.handoffs||a.daily-b.daily||
    b.pool-a.pool||a.transfer-b.transfer||a.weekly-b.weekly||a.i-b.i)
  return {choices,blocked}
}
function showRanking(r,minutes){
  const {choices,blocked}=rankCoverage(r,minutes)
  const picker=$('#fields [name=i]')
  const prior=picker.value||'-1'
  const hours=n=>Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':'')
  picker.innerHTML=choices.map((o,k)=>opt(o.i,(k+1)+'. '+db.staff[o.i].n+' · '+o.route,prior)).join('')
  $('#submitBtn').disabled=!choices.length
  function compare(){
    const selected=choices.find(o=>o.i===+picker.value)
    const shortlist=choices.slice(0,3)
    if(selected&&!shortlist.includes(selected))shortlist.push(selected)
    $('#why').innerHTML=`<div class=row><b>${choices.length?'Recommended nurses':'No eligible nurses'}</b><small class=right>${choices.length} eligible</small></div>
      ${shortlist.map(o=>`<button type=button class="list wide" data-pick="${o.i}" aria-pressed="${o===selected}">
        <span class=row><b>#${choices.indexOf(o)+1} · ${esc(db.staff[o.i].n)}</b><span class="badge right ${o.ot?'warn':''}">${o.ot?hours(o.ot)+' over 40h':'Within 40h'}</span></span>
        <small>${esc(o.route)} · ${hours(o.daily)} day · ${hours(o.weekly)} week</small>
        ${o.transfer?`<br><small>${o.handoffs} assigned patients to hand off${o.pool?' · Float pool':''}</small>`:''}
        ${o===selected?'<br>✓ Selected':''}</button>`).join('')}
      <details><summary>How rankings work</summary><p>Unit qualification and conflict checks come first. We favor less time above 40 scheduled hours this Monday–Sunday, fewer recorded patient handoffs, shorter days, float pool staff, pickups and lighter weeks. Hours include this offer and sample rosters. Verify actual availability and patient assignments. This estimate is for planning only.</p></details>
      <details><summary>${blocked.length} unavailable</summary><p>${blocked.join('<br>')}</p></details>`
    for(const button of $('#why').querySelectorAll('[data-pick]'))button.onclick=()=>{picker.value=button.dataset.pick;compare()}
  }
  picker.onchange=compare
  compare()
}
function offer(r){
  if(!coordinator()||r.state!=='Open')return
  modal('Offer coverage',`<p>${U[r.u]} · ${pretty(r.d)} · ${tm(r.a)}–${tm(r.b)}</p>
    <label>Travel minutes per direction for floats<input type=number name=travel required min=1 max=120 value=15></label>
    <label>Qualified candidates<select name=i required></select></label><div id=why></div>
    <p>Select the named employee under Staff Nurse to accept. Sending this offer does not change the schedule.</p>`,v=>{
    if(!v.i)return 'No eligible candidates.'
    const i=+v.i,c=candidate(r,i,+v.travel)
    if(c.error)return c.error
    Object.assign(r,{employeeId:db.staff[i].id,sourceId:c.x?.id??null,from:c.x?.u??null,travel:c.x?+v.travel:0})
    stepJob(r,'Offered','Offered to '+db.staff[i].n)
  },'Send offer')
  function list(){
    const minutes=+$('#fields [name=travel]').value
    showRanking(r,minutes)
  }
  $('#fields [name=travel]').oninput=list
  list()
}
function runJob(id,action){
  const r=jobs().find(x=>x.id===id)
  if(!r||closed(r)||!seeJob(r))return
  if(action==='offer')return offer(r)
  const i=staffIndex(r),day=db.d[r.d]
  if(['cancel','reopen','decline','miss'].includes(action)){
    if(action==='decline'&&!(role===4&&mine(r)&&r.state==='Offered'))return
    if(action==='miss'&&!(r.state==='Arriving'&&(lead()||coordinator())))return
    if(['cancel','reopen'].includes(action)&&(!lead()&&!coordinator()||r.state==='Arriving'))return
    const title={cancel:'Cancel request',reopen:'Return to staffing',decline:'Decline offer',miss:'Report missed arrival'}[action]
    return modal(title,`<label>Reason (demo only)<input required maxlength=100 name=reason></label>${action==='miss'?'<p>Receiving coverage stays open. Released time stays unavailable to both units.</p>':''}`,v=>{
      if(!v.reason.trim())return 'Enter a reason.'
      const msg=title+' · '+v.reason.trim()
      if(action==='cancel'||action==='miss')return stepJob(r,action==='cancel'?'Canceled':'Missed',msg)
      const person=db.staff[i]?.n
      Object.assign(r,{employeeId:null,from:null,travel:0,sourceId:null})
      stepJob(r,'Open',msg+' · '+person)
    },'Confirm')
  }
  if(!actionable(r))return
  if(action==='accept'&&r.state==='Offered'){
    const error=checkJob(r)
    if(error)return modal('Action blocked',`<p>${esc(error)}</p>`,()=>dlg.close(),'Close')
    return stepJob(r,r.from===null?'Arriving':'Accepted','Offer accepted by '+db.staff[i].n)
  }
  if(action==='release'&&r.state==='Accepted'){
    const departure=r.a-r.travel
    return modal('Approve release',`<p>${esc(db.staff[i].n)} leaves ${U[r.from]} at ${tm(departure)}. The receiving unit receives no coverage until arrival is confirmed.</p>
      <label><input type=checkbox required> I am acting for ${U[r.from]} and have confirmed patient handoff and relief.</label>`,()=>{
      const error=checkJob(r)
      if(error)return error
      const {x,depart,back}=candidate(r,i,r.travel)
      if(day.care?.[x.u]?.some(p=>p.rn===r.employeeId&&p.a<back&&p.b>depart))return 'Reassign this nurse’s patients on the sending unit before release.'
      day.s=day.s.filter(y=>y!==x)
      const add=(u,a,b)=>{if(b>a)day.s.push({i,u,a,b,caseId:r.id})}
      add(x.u,x.a,depart);add(8,depart,back);add(x.u,back,x.b)
      stepJob(r,'Arriving',db.units[r.from].name+' released '+db.staff[i].n+' at '+tm(depart))
    },'Release nurse')
  }
  if(action==='confirm'&&r.state==='Arriving'){
    return modal('Confirm arrival',`<p>${esc(db.staff[i].n)} · ${U[r.u]} · ${pretty(r.d)}</p>
    ${time('Care accepted at','t',r.a)}<p>Delayed minutes remain uncovered. The end stays at ${tm(r.b)}.</p>
    <label><input type=checkbox required> I am acting for ${U[r.u]} and confirm arrival and handoff.</label>`,v=>{
      const t=min(v.t)
      if(!(t>=r.a&&t<r.b))return 'Select a time within the requested interval.'
      if(!db.staff[i].skills.includes(r.u))return 'Competency changed. Review with staffing.'
      const hold=day.s.find(x=>x.caseId===r.id&&x.u===8)
      if(r.from!==null&&!hold)return 'Missing travel record. Review with staffing.'
      if(reliefBusy(day,db.staff[i].id,t,r.b))return "Conflicting relief duty."
      if(day.s.some(x=>x!==hold&&x.i===i&&x.a<r.b&&x.b>t))return 'New schedule conflict. Resolve it before confirming.'
      if(hold){
        const back=hold.b
        hold.b=t
        if(back>r.b)day.s.push({i,u:8,a:r.b,b:back,caseId:r.id})
      }
      day.s.push({i,u:r.u,a:t,b:r.b,caseId:r.id})
      r.arrival=t
      stepJob(r,'Confirmed',db.units[r.u].name+' accepted '+db.staff[i].n+' at '+tm(t))
    },'Confirm handoff')
  }
}
function jobBoard(){
  const priority={Critical:0,Urgent:1,Routine:2}
  const all=jobs().filter(seeJob).sort((a,b)=>Number(closed(a))-Number(closed(b))||Number(actionable(b))-Number(actionable(a))||priority[a.priority]-priority[b.priority])
  return `<section class="planbar row pad"><b>${attention().length} awaiting you</b><small>${db.name} · All dates · Local demo notifications</small>
    ${lead()||coordinator()?'<button class="primary right" onclick="newJob()">Request RN</button>':''}</section>
    ${all.map(r=>{
      const n=db.staff[staffIndex(r)]
      const btn=(action,label,primary=false)=>`<button class="${primary?'primary':''}" onclick="runJob('${r.id}','${action}')">${label}</button>`
      const src=r.from===null?'Available RN':U[r.from]+' · depart '+tm(r.a-r.travel)
      const next={Open:'Central staffing',Offered:esc(n?.n||''),Accepted:U[r.from]+' charge nurse',Arriving:U[r.u]+' charge nurse'}[r.state]
      const warning=['Offered','Accepted'].includes(r.state)?checkJob(r):''
      return `<section class="pad next"><div class=row><h2>${U[r.u]} · 1 RN</h2><span class="badge ${r.priority==='Routine'?'':'warn'}">${r.priority}</span><b class=right>${r.state==='Arriving'?'Awaiting arrival':r.state}</b></div>
        <p>${pretty(r.d)} · ${tm(r.a)} – ${tm(r.b)} · ${r.reason}</p>
        ${n?`<p><b>${esc(n.n)}</b> · ${src}${r.arrival?' · Accepted '+tm(r.arrival):''}</p>`:''}
        ${next?`<p>Next · ${next}</p>`:''}
        ${warning?`<p class=shortage>${esc(warning)}</p>`:''}
        <div class=row>
        ${r.state==='Open'&&coordinator()?btn('offer','Choose nurse',true):''}
        ${r.state==='Offered'&&role===4?btn('accept','Accept offer',true)+btn('decline','Decline'):''}
        ${r.state==='Accepted'&&lead()?btn('release','Review release',true):''}
        ${r.state==='Arriving'&&lead()?btn('confirm','Confirm arrival',true):''}
        ${r.state==='Arriving'&&(lead()||coordinator())?btn('miss','Missed arrival'):''}
        ${['Offered','Accepted'].includes(r.state)&&(lead()||coordinator())?btn('reopen','Return to staffing'):''}
        ${!closed(r)&&r.state!=='Arriving'&&(lead()||coordinator())?btn('cancel','Cancel request'):''}
        <button class=link onclick="daily('${r.d}',${r.u})">View schedule →</button></div>
        <details class=next><summary>History · ${r.history.length} events</summary>${r.history.map(h=>`<p>${esc(h.action)}<br>${esc(h.actor)} · ${new Date(h.at).toLocaleString()}</p>`).join('')}</details>
      </section>`
    }).join('')||'<section class="next pad">No requests yet. The Charge Nurse can request coverage from the dashboard. Switch roles in this browser to respond.</section>'}`
}

function latestNotice(){
  const event=jobs().filter(seeJob).map(r=>({r,h:r.history.at(-1)})).filter(x=>x.h)
    .sort((a,b)=>b.h.at.localeCompare(a.h.at))[0]
  if(!event)return ''
  const {r,h}=event
  return `<small class="jobUpdate">Latest · ${U[r.u]} · ${esc(h.action)} · ${new Date(h.at).toLocaleString()}</small>`
}
