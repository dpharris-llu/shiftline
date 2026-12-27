tabs.push('Staffing requests')
navIcons.push('swap')
for(const r of roles)r[2].splice(3,0,15)
const coordinator=()=>[0,3].includes(role)
const canOfferWork=r=>coordinator()||canApproveWork()&&(workPolicy().enabled||priorityAt(r.d).mode!=='off')
const lead=()=>[1,2].includes(role)
const closed=r=>['Confirmed','Canceled','Missed'].includes(r.state)
const jobs=()=>db.staffing||[]
const mine=r=>r.employeeId===db.staff[selfId].id
const seeJob=r=>role!==4||mine(r)
function actionable(r){
  return r.state==='Open'&&canOfferWork(r)||r.state==='Offered'&&role===4&&mine(r)||
    ['Accepted','Arriving'].includes(r.state)&&lead()
}
const attention=()=>jobs().filter(actionable)
function jobNotice(){
  const list=attention()
  return `<section class="planbar row pad"><b>Staffing requests</b><span class="badge ${list.length?'warn':''}">${list.length} awaiting you</span>
  <small>${list.length?U[list[0].u]+' · '+pretty(list[0].d)+' · '+list[0].state:'Hospital inbox · all dates'}</small>
  <button class="right link" onclick="go(15)">Open inbox →</button>${lead()?'<button class=primary onclick="newJob()">Request RN</button>':''}${latestNotice()}</section>`
}
function stepJob(r,state,action,nextTab=15,eventEmployee=r.employeeId,priorityDecision){
  r.state=state
  r.history.push({state,action,at:new Date().toISOString(),actor:identity(role),employeeId:eventEmployee,...(priorityDecision?{priorityDecision}:{})})
  date=r.d;day();tab=nextTab
  persist(db.units[r.u].name+' · '+action,true)
}
function addCoverageRequest(d,u,a,b,priority,reason){
  const r={id:uuid(),d,u,unitId:db.units[u].id,a,b,priority,reason,history:[],employeeId:null,from:null,travel:0,sourceId:null}
  db.staffing??=[]
  db.staffing.unshift(r)
  return r
}
function newJob(u=1,a=660,b=900,d=date,specialty,incidentId){
  if(!lead()&&!coordinator())return
  const incident=incidentId?incidentFor(incidentId):null
  modal('Request one RN',`<p>${db.name} · ${pretty(d)}. Times before 07:00 fall on the following date.</p>
  ${sel('Receiving unit','u',units(u))}<div class=pair>${time('Needed from','a',a)+time('Until','b',b)}</div>
  ${sel('Specialty','specialty',opt('any','Any qualified RN',specialty??'any')+specialties.map(skill=>opt(skill,skill,specialty)).join(''))}
  ${sel('Priority','priority',['Routine','Urgent','Critical'].map(p=>opt(p,p,incident?.severity??'Routine')).join(''))}
  ${sel('Reason','reason','<option>Increased acuity</option><option>Call-out</option><option>Break relief</option><option>New admission</option><option>Open shift</option>')}
  <p>This creates a local request. Use the role picker to respond.</p>`,v=>{
    const a=min(v.a),b=timeEnd(v.b)
    if(!(a<b))return 'End must follow start within the staffing day.'
    if(incidentId&&(!incident||!incidentOpen(incident)||incident.d!==d||incidentUnit(incident)!==+v.u||
      a<incident.a||incident.b!==undefined&&b>incident.b||incident.skill&&incident.skill!==v.specialty))
      return 'Keep the request within the open incident’s unit, interval and specialty.'
    const r=addCoverageRequest(d,+v.u,a,b,v.priority,v.reason)
    if(specialties.includes(v.specialty))r.specialty=v.specialty
    if(incident)r.incidentId=incident.id
    stepJob(r,'Open',r.specialty?'Requested one RN · '+r.specialty:'Requested one RN')
  },'Submit staffing request')
}
function pendingOffer(id,d,a,b,except){
  return jobs().some(r=>r!==except&&!closed(r)&&r.employeeId===id&&r.d===d&&intersects(a,b,r.a-r.travel,r.b+r.travel))
}
function candidate(r,i,travel){
  const p=db.staff[i],day=db.d[r.d]
  if(r.calloutId&&jobs().some(j=>j.calloutId===r.calloutId&&intersects(r.a,r.b,j.a,j.b)&&
    j.history.some(e=>e.employeeId===p?.id&&['Decline offer','Report missed arrival','Report missed handoff'].some(action=>e.action.startsWith(action)))))
    return {error:'Declined or missed an overlapping replacement offer.'}
  const error=credentialIssue(p,r.u,r.d,r.b)||workforceConflict(p?.id,r.d,r.a,r.b);if(error)return {error}
  if(r.specialty&&!p.specialties?.includes(r.specialty))return {error:'Required specialty missing · '+r.specialty}
  const overlap=day.s.filter(x=>x.i===i&&x.a<r.b&&x.b>r.a)
  const x=overlap[0]
  if(x&&(overlap.length>1||x.u===r.u||x.u===8||x.group||x.caseId||x.a>r.a||x.b<r.b))return {error:'Conflicting assignment or partial overlap.'}
  const depart=x?r.a-travel:r.a
  const back=x&&r.b<x.b?r.b+travel:r.b
  const availability=workforceConflict(p.id,r.d,depart,back);if(availability)return {error:availability}
  if(reliefBusy(day,p.id,depart,back)||x&&breakDuty(day,x))return {error:'Break or relief conflict.'}
  if(x&&(depart<x.a||back>x.b))return {error:'Travel exceeds the source shift.'}
  if(pendingOffer(p.id,r.d,depart,back,r))return {error:'Another offer is pending.'}
  if(x){
    const remaining=day.s.filter(y=>y!==x)
    if(gaps(x.u,remaining,day).some(g=>g.a<back&&g.b>depart))return {error:'Sending unit needs replacement coverage.'}
    const issue=sourceSafeguardIssue(day,x.u,depart,back,remaining)
    if(issue)return {error:issue}
  }
  const work=x?workAssessment([{
    d:r.d,remove:[x],
    add:[[x.u,x.a,depart],[8,depart,r.a],[r.u,r.a,r.b],[8,r.b,back],[x.u,back,x.b]]
      .filter(([,a,b])=>a<b).map(([u,a,b])=>({i,u,a,b}))
  }]):assessShift(r.d,{i,u:r.u,a:r.a,b:r.b})
  if(work?.blocks.length)return {error:work.blocks.join(' ')}
  const agreement=x?null:staffingAgreement(r,i)
  const block=cbaBlock(agreement)
  if(block)return {error:block}
  return {x,depart,back,work,agreement}
}
function checkJob(r){
  const c=candidate(r,staffIndex(r),r.travel)
  if(c.error)return c.error
  const cbaIssue=staffingAgreementIssue(r,r.a)
  if(cbaIssue)return cbaIssue
  if((c.x?.id??null)!==r.sourceId)return 'The roster changed. Return this request to staffing.'
  if(c.work?.items.length&&!approvalMatches(c.work,r.workApproval))return 'Work-limit approval has changed. Return this request to staffing.'
  return ''
}
// All calculations use staffing dates and scheduled minutes.
function rankCoverage(r,travel){
  const totals=laborMinutes(r.d)
  const choices=[],blocked=[],days=new Map(),policy=priorityAt(r.d)
  const declined=new Set(policy.mode==='off'?[]:r.history?.filter(e=>e.action.startsWith('Decline offer')).map(e=>e.employeeId))
  db.staff.forEach((p,i)=>{
    if(declined.has(p.id)){blocked.push(esc(p.n)+' · Declined this request.');return}
    const c=candidate(r,i,travel)
    if(c.error){blocked.push(esc(p.n)+' · '+esc(c.error));return}
    const extra=c.x?0:r.b-r.a
    const weekly=totals[i].weekly+extra,daily=totals[i].daily+extra
    const ot=Math.max(0,weekly-payrollThreshold())
    const cost=addedCost(p.kind,weekly,extra)
    const source=c.x?.u
    const patients=c.x?(db.d[r.d].care?.[source]||[]).filter(x=>x.rn===p.id&&intersects(x.a,x.b,c.depart,c.back)):[]
    const handoffs=new Set(patients.map(x=>x.id)).size
    const pool=p.kind==='Float pool'
    const route=c.x?db.units[source].name+' · leave '+tm(c.depart):p.kind+' · pickup'
    const preferred=preferredMinutes(p.id,r.d,r.a,r.b)
    const priority=policy.mode==='off'?null:priorityCandidate(r,i,!!c.x,c.work,c.agreement,days)
    choices.push({i,priority,agreement:c.agreement,cost,weekly,daily,ot,handoffs,pool,route,preferred,work:c.work,transfer:!!c.x})
  })
  const rank=hospitalPolicy('scheduling').rank
  choices.sort((a,b)=>{
    if(policy.mode!=='off')return comparePriority(a.priority,b.priority,policy)
    for(const key of rank){
      const difference=['pool','preferred'].includes(key)?b[key]-a[key]:a[key]-b[key]
      if(difference)return difference
    }
    return a.i-b.i
  })
  return {choices,blocked}
}
function showRanking(r,minutes,onPreview=()=>{}){
  const {choices,blocked}=rankCoverage(r,minutes)
  const picker=$('#fields [name=i]')
  const prior=picker.value||'-1'
  const hours=n=>Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':'')
  picker.innerHTML=choices.map((o,k)=>opt(o.i,(k+1)+'. '+db.staff[o.i].n+' · '+usd(o.cost)+' added · '+o.route,prior)).join('')
  $('#submitBtn').disabled=!choices.length
  function compare(){
    const selected=choices.find(o=>o.i===+picker.value)
    const priority=offerPriority(r,choices,selected?.i)
    onPreview(priority)
    const shortlist=choices.slice(0,3)
    if(selected&&!shortlist.includes(selected))shortlist.push(selected)
    $('#why').innerHTML=`<div class=row><b>${choices.length?'Recommended nurses':'No eligible nurses'}</b><small class=right>${choices.length} eligible</small></div>
      ${shortlist.map(o=>`<button type=button class="list wide" data-pick="${o.i}" aria-pressed="${o===selected}">
        <span class=row><b>#${choices.indexOf(o)+1} · ${esc(db.staff[o.i].n)}</b><span class="badge right ${o.ot?'warn':''}">${o.ot?hours(o.ot)+' over '+hours(payrollThreshold()):'Within '+hours(payrollThreshold())}</span></span>
        <small>${esc(o.route)} · ${hours(o.daily)} day · ${hours(o.weekly)} week${o.preferred?' · '+o.preferred+' preferred min':''}</small>
        <br><b>${usd(o.cost)} additional weekly cost</b>
        ${o.transfer?`<br><small>${o.handoffs} assigned patients to hand off${o.pool?' · Float pool':''}</small>`:''}
        ${o.priority?`<br><small>${esc(priorityLabel(o.priority,priorityAt(r.d)))}</small>`:''}
        ${o===selected?'<br>✓ Selected':''}</button>`).join('')}
      <p>Illustrative rates · Includes extra overtime premium. Transfers reuse scheduled hours. Cost does not affect rank.</p>
      <details><summary>How rankings work</summary><p>Unit qualification and conflict checks come first. Current ranking priorities are ${priority?priority.policy.order.map(k=>priorityGroups[k]).join(', '):hospitalPolicy('scheduling').rank.map(k=>rankCriteria[k]).join(', ')}. Hours include this offer and sample rosters. Verify actual availability and patient assignments. This estimate is for planning only.</p></details>
      <details><summary>${blocked.length} unavailable</summary><p>${blocked.join('<br>')}</p></details>`
    const review=selected?.work
    const needsCba=cbaNeedsManager(selected?.agreement)
    $('#offerWorkReview').innerHTML=prioritySummary(priority,true)+cbaSummary(selected?.agreement)+
      (needsCba&&!canApproveWork()?'<p>A Nurse Manager must approve this overtime.</p>':'')+
      (needsCba&&canApproveWork()&&!review?.items.length?workReason():'')+
      workFields(review??{blocks:[],items:[]})+
      (review?.items.length&&!canApproveWork()?'<p>A Nurse Manager can review this offer.</p>':'')
    $('#submitBtn').disabled=!selected||priorityDenied(priority)||Boolean((needsCba||review?.items.length)&&!canApproveWork())
    for(const button of $('#why').querySelectorAll('[data-pick]'))button.onclick=()=>{picker.value=button.dataset.pick;compare()}
  }
  picker.onchange=compare
  compare()
}
function offer(r){
  if(!canOfferWork(r)||failed||r.state!=='Open')return
  let displayedPriority
  modal('Offer coverage',`<p>${U[r.u]} · ${pretty(r.d)} · ${tm(r.a)}–${tm(r.b)}</p>
    <label>Travel minutes per direction for floats<input type=number name=travel required min=1 max=120 value="${floatTravelDefault()}"></label>
    <label>Qualified candidates<select name=i required></select></label><div id=why></div><div id=offerWorkReview></div>
    <p>Select the named employee under Staff Nurse to accept. Sending this offer does not change the schedule.</p>`,v=>{
    if(!canOfferWork(r)||failed||r.state!=='Open')return 'Reopen the staffing request.'
    if(!v.i||!db.staff[+v.i]||!Number.isInteger(+v.travel)||+v.travel<1||+v.travel>120)return 'Select a current candidate and valid travel time.'
    const i=+v.i,c=candidate(r,i,+v.travel)
    if(c.error)return c.error
    let decision
    if(displayedPriority||priorityAt(r.d).mode!=='off'){
      const {choices}=rankCoverage(r,+v.travel)
      const current=offerPriority(r,choices,i)
      if(!current)return 'Candidate or policy changed. Review the offer again.'
      const error=priorityError(displayedPriority,current,v)
      if(error)return error
      if(cbaNeedsManager(c.agreement)&&(!canApproveWork()||!v.workReason?.trim()||v.workReason.trim().length>150))
        return 'A Nurse Manager must document the CBA overtime approval.'
      decision=recordPriority(current,v)
      if(cbaNeedsManager(c.agreement))decision.overtimeReason=v.workReason.trim()
    }
    const issue=c.work?validateWork(c.work,v.workReason):''
    if(issue)return issue
    if(c.work?.items.length)r.workApproval=workApproval(c.work,v.workReason)
    else delete r.workApproval
    Object.assign(r,{employeeId:db.staff[i].id,sourceId:c.x?.id??null,from:c.x?.u??null,travel:c.x?+v.travel:0})
    stepJob(r,'Offered','Offered to '+db.staff[i].n+(r.workApproval?' · Policy '+r.workApproval.version+' exception · '+r.workApproval.reason:''),15,r.employeeId,decision)
  },'Send offer')
  function list(){
    const minutes=+$('#fields [name=travel]').value
    showRanking(r,minutes,review=>{displayedPriority=review})
  }
  $('#fields [name=travel]').oninput=list
  list()
}
function runJob(id,action){
  const r=jobs().find(x=>x.id===id)
  if(failed||!r||closed(r)||!seeJob(r))return
  if(action==='offer')return offer(r)
  const i=staffIndex(r),day=db.d[r.d]
  if(['cancel','reopen','decline','miss'].includes(action)){
    const canReturn=action==='reopen'&&r.state==='Arriving'&&r.from===null&&canApproveWork()&&
      !recordedArrival(day,r)&&staffingAgreementIssue(r,r.a)
    if(action==='decline'&&!(role===4&&mine(r)&&r.state==='Offered'))return
    if(action==='miss'&&!(r.state==='Arriving'&&(lead()||coordinator())))return
    if(['cancel','reopen'].includes(action)&&(!lead()&&!coordinator()||r.state==='Arriving'&&!canReturn))return
    const title={cancel:'Cancel request',reopen:'Return to staffing',decline:'Decline offer',miss:recordedArrival(day,r)?'Report missed handoff':'Report missed arrival'}[action]
    return modal(title,`<label>Reason (demo only)<input required maxlength=100 name=reason></label>${action==='miss'?'<p>Receiving coverage stays open. Released time stays unavailable to both units.</p>':''}`,v=>{
      if(!v.reason.trim())return 'Enter a reason.'
      const msg=title+' · '+v.reason.trim()
      if(action==='cancel'||action==='miss')return stepJob(r,action==='cancel'?'Canceled':'Missed',msg)
      const person=db.staff[i]
      delete r.workApproval
      Object.assign(r,{employeeId:null,from:null,travel:0,sourceId:null})
      stepJob(r,'Open',msg+' · '+person?.n,15,person?.id??null)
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
      const physical=presenceAt(day,r.employeeId,depart)
      if(physical?.unitId===db.units[x.u].id)recordLiveMovement(day,r.employeeId,x.u,depart,'Depart',r.id)
      else if(responsibilityAt(day,r.employeeId,depart)?.unitId===db.units[x.u].id)
        appendLive(day,r.employeeId,db.units[x.u].id,depart,'Release',r.id)
      omitRotation(day,x)
      day.s=day.s.filter(y=>y!==x)
      const add=(u,a,b)=>{if(b>a)day.s.push({i,u,a,b,caseId:r.id})}
      add(x.u,x.a,depart);add(8,depart,back);add(x.u,back,x.b)
      stepJob(r,'Arriving',db.units[r.from].name+' released '+db.staff[i].n+' at '+tm(depart))
    },'Release nurse')
  }
  if(action==='confirm'&&r.state==='Arriving'){
    const assess=t=>r.from===null?assessShift(r.d,{i,u:r.u,a:t,b:r.b}):null
    const initial=assess(r.a)
    modal('Confirm arrival',`<p>${esc(db.staff[i].n)} · ${U[r.u]} · ${pretty(r.d)}</p>
    ${time('Care accepted at','t',Math.max(r.a,recordedArrival(day,r)?.t??r.a))}
    <p>Delayed minutes remain uncovered. The end stays at ${tm(r.b)}. Live coverage also requires a recorded unit check-in.</p>
    <label><input type=checkbox required> I am acting for ${U[r.u]} and confirm arrival and handoff.</label>
    <div id=arrivalWork>${initial&&!approvalMatches(initial,r.workApproval)?workFields(initial):''}</div>`,v=>{
      const t=min(v.t)
      if(!(t>=r.a&&t<r.b))return 'Select a time within the requested interval.'
      const checkIn=liveEvents(day).findLast(e=>e.caseId===r.id&&e.kind==='CheckIn')
      if(checkIn&&t<checkIn.t)return 'Care acceptance cannot precede recorded check-in.'
      const liveIssue=liveHandoffIssue(day,r.employeeId,r.u,t,false)
      if(liveIssue)return liveIssue
      const issue=credentialIssue(db.staff[i],r.u,r.d,r.b);if(issue)return issue
      if(r.specialty&&!db.staff[i].specialties?.includes(r.specialty))return 'Required specialty missing · '+r.specialty
      const availability=workforceConflict(db.staff[i].id,r.d,t,r.b)
      if(availability)return availability
      const hold=day.s.find(x=>x.caseId===r.id&&x.u===8)
      if(r.from!==null&&!hold)return 'Missing travel record. Review with staffing.'
      if(reliefBusy(day,db.staff[i].id,t,r.b))return "Conflicting relief duty."
      if(day.s.some(x=>x!==hold&&x.i===i&&x.a<r.b&&x.b>t))return 'New schedule conflict. Resolve it before confirming.'
      const cbaIssue=staffingAgreementIssue(r,t)
      if(cbaIssue)return cbaIssue
      const review=assess(t)
      const error=review?validateWork(review,v.workReason,r.workApproval):''
      if(error)return error
      const revised=review?.items.length&&!approvalMatches(review,r.workApproval)
      if(revised)r.workApproval=workApproval(review,v.workReason)
      if(hold){
        const back=hold.b
        hold.b=recordedArrival(day,r,t)?.t??t
        if(hold.b<=hold.a)day.s=day.s.filter(x=>x!==hold)
        if(back>r.b)day.s.push({i,u:8,a:r.b,b:back,caseId:r.id})
      }
      const row={i,u:r.u,a:t,b:r.b,caseId:r.id}
      if(r.workApproval)row.workApproval=r.workApproval
      day.s.push(row)
      r.arrival=t
      appendLive(day,r.employeeId,r.unitId,t,'Accept',r.id)
      stepJob(r,'Confirmed',db.units[r.u].name+' accepted '+db.staff[i].n+' at '+tm(t)+(revised?' · Policy '+r.workApproval.version+' exception · '+r.workApproval.reason:''))
    },'Confirm handoff')
    $('form').elements.t.onchange=e=>{
      const t=min(e.target.value)
      const review=t>=r.a&&t<r.b?assess(t):null
      $('#arrivalWork').innerHTML=review&&!approvalMatches(review,r.workApproval)?workFields(review):''
    }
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
      const decision=r.history.findLast(h=>h.state==='Offered')?.priorityDecision
      const warning=['Offered','Accepted'].includes(r.state)?checkJob(r):
        r.state==='Arriving'&&r.from===null?staffingAgreementIssue(r,r.a):''
      const physical=r.employeeId&&recordedArrival(readDay(r.d),r,r.arrival??1859)
      return `<section class="pad next"><div class=row><h2>${U[r.u]} · 1 RN</h2><span class="badge ${r.priority==='Routine'?'':'warn'}">${r.priority}</span><b class=right>${r.state==='Arriving'?'Awaiting arrival':r.state}</b></div>
        <p>${pretty(r.d)} · ${tm(r.a)} – ${tm(r.b)} · ${r.reason}${r.specialty?' · '+r.specialty:''}</p>
        ${r.incidentId&&role!==4?`<p><button class=link onclick="openIncident('${r.incidentId}')">View linked incident</button></p>`:''}
        ${r.calloutId&&role!==4?`<p><button class=link onclick="date='${r.d}';go(23)">View linked call-out</button></p>`:''}
        ${n?`<p><b>${esc(n.n)}</b> · ${src}${r.arrival?' · Accepted '+tm(r.arrival):''}</p>`:''}
        ${physical?`<p>Physical check-in · ${tm(physical.t)}</p>`:''}
        ${next?`<p>Next · ${next}</p>`:''}
        ${r.workApproval?`<p>Work-limit exception · Policy ${r.workApproval.version} · ${esc(r.workApproval.reason)}</p>`:''}
        ${['Offered','Arriving'].includes(r.state)?cbaSummary(decision?.agreement,'CBA at offer'):''}
        ${warning?`<p class=shortage>${esc(warning)}</p>`:''}
        <div class=row>
        ${r.state==='Open'&&canOfferWork(r)?btn('offer','Choose nurse',true):''}
        ${r.state==='Offered'&&role===4?btn('accept','Accept offer',true)+btn('decline','Decline'):''}
        ${r.state==='Accepted'&&lead()?btn('release','Review release',true):''}
        ${r.state==='Arriving'&&(canRecordHandoff()||role===4)&&!recordedArrival(db.d[r.d],r)?
          `<button onclick="openStaffingCheckIn('${r.id}')">Record check-in</button>`:''}
        ${r.state==='Arriving'&&lead()?btn('confirm','Confirm arrival',true):''}
        ${r.state==='Arriving'&&(lead()||coordinator())?btn('miss',physical?'Missed handoff':'Missed arrival'):''}
        ${r.state==='Arriving'&&warning&&!physical&&canApproveWork()?btn('reopen','Return to staffing'):''}
        ${['Offered','Accepted'].includes(r.state)&&(lead()||coordinator())?btn('reopen','Return to staffing'):''}
        ${!closed(r)&&r.state!=='Arriving'&&(lead()||coordinator())?btn('cancel','Cancel request'):''}
        <button class=link onclick="daily('${r.d}',${r.u})">View schedule →</button></div>
        <details class=next><summary>History · ${r.history.length} events</summary>${r.history.map(h=>`<p>${esc(h.action)}<br>${esc(h.actor)} · ${new Date(h.at).toLocaleString()}</p>${prioritySummary(h.priorityDecision)}`).join('')}</details>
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
