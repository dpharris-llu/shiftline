// Live unit presence and care responsibility are two independently recorded event streams.
tabs.push('Live coverage')
navIcons.push('pulse')
roles.forEach(r=>r[2].push(24))

const canRecordHandoff=()=>[1,2,3].includes(role)
const liveEvents=day=>day.live??[]
const movementEvent=e=>e.kind==='CheckIn'||e.kind==='Depart'
const presentEvents=(day,id)=>liveEvents(day).filter(e=>e.employeeId===id&&movementEvent(e))
const handoffEvents=(day,id)=>liveEvents(day).filter(e=>e.employeeId===id&&!movementEvent(e))
const lastAt=(rows,t)=>[...rows].sort((a,b)=>a.t-b.t).findLast(e=>e.t<=t)

function presenceAt(day,id,t){
  const e=lastAt(presentEvents(day,id),t)
  return e?.kind==='CheckIn'?e:null
}
function responsibilityAt(day,id,t){
  const e=lastAt(handoffEvents(day,id),t)
  return e?.kind==='Accept'?e:null
}
function appendLive(day,employeeId,unitId,t,kind,caseId){
  const event={id:uuid(),employeeId,unitId,t,kind,at:new Date().toISOString(),actor:identity(role),role}
  if(caseId)event.caseId=caseId
  day.live??=[]
  day.live.push(event)
}
function absenceSince(id,d,a,t){
  return calloutConflict(id,d,a,t+1)||
    workforce().some(r=>isLeave(r)&&r.owner===id&&r.state==='Approved'&&workforceOverlap(r,d,a,t+1))
}
function actualBreaks(day,t){
  return breakRows(day).filter(b=>['Active','Completed','Interrupted'].includes(b.status)&&b.a<=t&&t<(b.stop??1860))
}
function indexLiveVisits(day){
  const people=new Map(db.staff.map(p=>[p.id,{worker:p,movements:[],handoffs:[]}]))
  for(const e of [...liveEvents(day)].sort((a,b)=>a.t-b.t)){
    const series=people.get(e.employeeId)
    if(series)(movementEvent(e)?series.movements:series.handoffs).push(e)
  }
  return [...people.values()].filter(series=>series.movements.length)
}
function liveRosterAt(day,u,t,visits=indexLiveVisits(day)){
  const d=rosterDate(day),unitId=db.units[u].id
  const checked=new Set(),confirmed=new Set()
  const relief=actualBreaks(day,t)
  for(const {worker,movements,handoffs} of visits){
    const id=worker.id,visit=movements.findLast(e=>e.t<=t)
    if(visit?.kind!=='CheckIn'||visit.unitId!==unitId)continue
    checked.add(id)
    if(credentialIssue(worker,u,d,t+1)||absenceSince(id,d,t,t))continue
    if(relief.some(b=>b.owner===id))continue
    const duty=handoffs.findLast(e=>e.t<=t)
    if(duty?.kind==='Accept'&&duty.unitId===unitId&&duty.t>=visit.t&&!absenceSince(id,d,duty.t,t))
      confirmed.add(id)
    if(relief.some(b=>b.unitId===unitId&&b.relief===id&&visit.t<=b.a&&!absenceSince(id,d,b.a,t)))
      confirmed.add(id)
  }
  return {checked,confirmed}
}
function liveUnitAt(day,u,t){
  const {checked,confirmed}=liveRosterAt(day,u,t)
  const planned=coverageRoster(day).filter(x=>x.u===u&&x.a<=t&&t<x.b).length
  const need=required(u,t,day)
  return {checked,confirmed,planned,need,short:Math.max(0,need-confirmed.size)}
}
function liveCoverageTicks(day,u,from,until){
  if(from>=until)return []
  const d=rosterDate(day),bounds=new Set([from,until,1440,day.acu[u][3],...staffingReviewTicks(day,u),...demandAdjustmentTicks(day,u)])
  for(const e of liveEvents(day))bounds.add(e.t)
  for(const x of [...breakRows(day),...(day.care?.[u]??[])]){bounds.add(x.a);bounds.add(x.stop??x.b)}
  for(const c of callouts().filter(c=>c.d===d)){bounds.add(c.a);bounds.add(c.b)}
  for(const r of workforce().filter(r=>isLeave(r)&&r.state==='Approved')){
    for(const t of workforceWindow(r,d)??[])bounds.add(t)
  }
  return [...bounds].filter(t=>from<=t&&t<=until).sort((a,b)=>a-b)
}
function liveShortages(day,u,from,until){
  const minutes=liveCoverageTicks(day,u,from,until),gaps=[],visits=indexLiveVisits(day)
  for(let i=0;i<minutes.length-1;i++){
    const a=minutes[i],b=minutes[i+1]
    const n=Math.max(0,required(u,a,day)-liveRosterAt(day,u,a,visits).confirmed.size)
    if(!n)continue
    const prior=gaps.at(-1)
    if(prior?.b===a&&prior.n===n)prior.b=b
    else gaps.push({a,b,n})
  }
  return gaps
}
function liveMovementIssue(day,id,u,t,kind){
  const unitId=db.units[u].id
  const physical=presentEvents(day,id)
  if(kind==='CheckIn'&&physical.some(e=>e.t>t))return 'A later movement is already recorded. Review its history first.'
  const here=presenceAt(day,id,t)
  if(kind==='CheckIn'&&here)return here.unitId===unitId?'Already checked in to this unit.':'Record departure from the current unit first.'
  if(kind==='Depart'&&here?.unitId!==unitId)return 'There is no check-in to this unit at that time.'
  return ''
}
function recordLiveMovement(day,id,u,t,kind,caseId){
  const unitId=db.units[u].id
  if(kind==='Depart'&&responsibilityAt(day,id,t)?.unitId===unitId)
    appendLive(day,id,unitId,t,'Release',caseId)
  appendLive(day,id,unitId,t,kind,caseId)
}
function liveHandoffIssue(day,id,u,t,requirePresence=true){
  const d=rosterDate(day),unitId=db.units[u].id
  const worker=employee(id)
  const clinical=handoffEvents(day,id)
  if(clinical.some(e=>e.t>t))return 'A later handoff is already recorded.'
  const active=responsibilityAt(day,id,t)
  if(active)return active.unitId===unitId?'Care responsibility is already recorded for this unit.':'Release the current unit responsibility first.'
  const visit=presenceAt(day,id,t)
  if(requirePresence&&visit?.unitId!==unitId)return 'Record a check-in to this unit before accepting care.'
  if(visit&&visit.unitId!==unitId)return 'The nurse is recorded in another unit.'
  if(actualBreaks(day,t).some(b=>b.owner===id))return 'Record handback from the active break first.'
  return credentialIssue(worker,u,d,t+1)||workforceConflict(id,d,t,t+1,true)||calloutConflict(id,d,t,t+1)
}
function liveAction(kind,u=liveUnit,staffingId){
  if(failed||(!canRecordHandoff()&&role!==4)||(['Accept','Release'].includes(kind)&&!canRecordHandoff()))return
  const d=date,day=D
  const job=staffingId?jobs().find(r=>r.id===staffingId&&r.d===d&&r.state==='Arriving'&&r.u===u):null
  if(staffingId&&(!job||role===4&&!mine(job)))return
  const selected=job?staffIndex(job):role===4?selfId:liveEmployee
  const who=job||role===4?`<p>${nurseName(db.staff[selected].id)}</p>`:sel('Nurse','employee',staff(selected))
  const title={CheckIn:'Record check-in',Depart:'Record departure',Accept:'Accept care responsibility',Release:'End care responsibility'}[kind]
  const starting=kind==='CheckIn'||kind==='Accept'
  const eventTime=job?Math.max(atMinute,job.a):atMinute
  modal(title,`<p>${U[u]} · ${pretty(d)}</p>${who}${time('Effective time','t',eventTime)}
    ${kind==='Accept'?'<p>Confirm that patient care has been handed over to this nurse for the unit.</p><label><input type=checkbox required> Care responsibility accepted</label>':''}
    ${kind==='Depart'?'<p>Departure also closes any recorded care responsibility for this unit.</p>':''}`,v=>{
    if(failed||date!==d||D!==day)return 'The staffing date changed. Open the action again.'
    const t=starting?min(v.t):timeEnd(v.t)
    if(!(t>=420&&t<=(starting?1859:1860)))return 'Choose a time within this staffing day.'
    const i=role===4?selfId:job?selected:+v.employee,id=db.staff[i]?.id
    if(!id)return 'Choose a nurse.'
    let issue
    if(movementEvent({kind}))issue=liveMovementIssue(day,id,u,t,kind)
    else if(kind==='Accept'){
      issue=liveHandoffIssue(day,id,u,t)
      if(!issue&&!day.s.some(x=>x.i===i&&x.u===u&&x.a<=t&&t<x.b))
        issue='An eligible assignment covering this time is required. Confirm operational requests in Staffing requests.'
    }else if(handoffEvents(day,id).some(e=>e.t>t)||responsibilityAt(day,id,t)?.unitId!==db.units[u].id)
      issue='There is no active care responsibility to end at that time.'
    if(issue)return issue
    if(movementEvent({kind}))recordLiveMovement(day,id,u,t,kind,job?.id)
    else appendLive(day,id,db.units[u].id,t,kind)
    liveEmployee=i;liveUnit=u
    // A closing event at 07:00 next day is recorded at minute 1860.
    atMinute=Math.min(t,1859)
    persist(title+' · '+db.staff[i].n+' · '+U[u]+' '+tm(t),true)
  },title)
}

function openStaffingCheckIn(id){
  const r=jobs().find(x=>x.id===id)
  if(!r||r.state!=='Arriving'||!seeJob(r)||!(canRecordHandoff()||role===4))return
  date=r.d;day()
  liveAction('CheckIn',r.u,id)
}
function recordedArrival(day,r,t=1859){
  const visit=presenceAt(day,r.employeeId,t)
  const departure=r.from===null?420:r.a-r.travel
  return visit?.unitId===r.unitId&&visit.t>=departure?visit:null
}

let liveUnit=0,liveEmployee=0,liveFrom=420
function setLiveFrom(value){
  if(!value)return
  liveFrom=min(value)
  render()
}
const liveLabels={CheckIn:'Checked in',Depart:'Left unit',Accept:'Care accepted',Release:'Responsibility ended'}
function liveBoard(){
  const u=liveUnit,t=atMinute
  const own=db.staff[selfId].id
  const browserUnit=presenceAt(D,own,t)?.unitId
  const canMove=canRecordHandoff()||role===4
  const filters=`<section class="planbar pad row">${timeControls()}
    <label>Live unit <select aria-label="Live unit" onchange="liveUnit=+this.value;render()">${units(u)}</select></label></section>`
  const actions=canMove?`<div class="row pad"><button onclick="liveAction('CheckIn')">Record check-in</button>
    <button onclick="liveAction('Depart')">Record departure</button>
    ${canRecordHandoff()?`<button class=primary onclick="liveAction('Accept')">Accept care responsibility</button>
    <button onclick="liveAction('Release')">End care responsibility</button>`:''}</div>`:''
  const history=liveEvents(D).filter(e=>e.unitId===db.units[u].id&&(role!==4||e.employeeId===own))
    .sort((a,b)=>b.t-a.t)
  const ledger=`<section class="pad next"><h2>Recorded unit activity</h2>
    ${history.map(e=>`<div class="list row"><b>${tm(e.t)} · ${liveLabels[e.kind]}</b><span>${nurseName(e.employeeId)}</span>
      <small>${esc(e.actor)} · ${publicationTime(e.at)}</small></div>`).join('')||'<p>No unit activity recorded.</p>'}</section>`
  if(role===4){
    const visit=presenceAt(D,own,t),duty=responsibilityAt(D,own,t)
    const onUnit=visit?.unitId===db.units[u].id
    const accepted=onUnit&&liveRosterAt(D,u,t).confirmed.has(own)
    return filters+actions+`<section class=pad><h2>My unit status</h2>
      <p>${onUnit?'Checked in at '+tm(visit.t):browserUnit?'Checked in on another unit':'Check-in pending'}
      · ${accepted?(duty?.unitId===browserUnit?'Care accepted at '+tm(duty.t):'Confirmed relief'):'Care confirmation pending'}</p></section>`+ledger
  }
  const cur=liveUnitAt(D,u,t),from=Math.min(liveFrom,t),shortages=liveShortages(D,u,from,t)
  const metrics=[['Required',cur.need],['Projected',cur.planned],['Checked in',cur.checked.size],['Care accepted',cur.confirmed.size],['RN short',cur.short]]
  const waiting=[...cur.checked].filter(id=>!cur.confirmed.has(id))
  const currentMix=specialtyShortages(u,cur.confirmed)
  const visits=indexLiveVisits(D)
  const ticks=liveCoverageTicks(D,u,from,t)
  const elapsedMix=specialtyWindows(u,ticks,at=>liveRosterAt(D,u,at,visits).confirmed)
  const stateGaps=californiaShortages(D,u,ticks,at=>liveRosterAt(D,u,at,visits).confirmed.size)
  const statePresence=db.units[u].californiaUnitType==='emergency'?
    [...cur.checked].filter(id=>!credentialIssue(employee(id),u,date,t+1)).length:undefined
  return filters+actions+`<div class=metrics>${metrics.map(([label,value])=>`<section>${label}<b>${value}</b></section>`).join('')}</div>
    <section class="pad next"><h2>${U[u]} · ${tm(t)}</h2>
    ${acuityNotice(D,u,t)}
    ${californiaCoverageNotice(D,u,t,cur.confirmed.size,'confirmed',statePresence)}
    ${cur.short&&canTrackIncident()?`<button onclick="trackIncident('Live RN shortage',${u})">Track live gap</button>`:''}
    ${currentMix.map(({skill,n})=>`<div class="row shortage"><span>${skill} · ${n} RN short now</span>
      ${canTrackIncident()?`<button class=link onclick="trackIncident('Live specialty shortage',${u},undefined,undefined,'${skill}')">Track live specialty gap</button>`:''}</div>`).join('')}
    <p><b>Checked in, awaiting coverage credit</b> · ${waiting.map(nurseName).join(', ')||'None'}</p>
    <p><b>Confirmed for care</b> · ${[...cur.confirmed].map(nurseName).join(', ')||'None'}</p></section>
    <section class="pad next"><div class=row><h2>Elapsed coverage gaps</h2>
      <label>From <input type=time aria-label="Gap history from" value="${wall(liveFrom)}" onchange="setLiveFrom(this.value)"></label></div>
      <p>${amount(shortages)} RN-min short · ${tm(from)}–${tm(t)}</p>
      ${californiaGapList(stateGaps,'Elapsed intervals below California minimum')}
      ${elapsedMix.length?`<h3>Elapsed specialty gaps</h3>${specialtyGapRows(elapsedMix,date,false)}`:''}
      ${shortages.map(g=>`<div class=list>${tm(g.a)}–${tm(g.b)} · ${g.n} RN short · ${(g.b-g.a)*g.n} RN-min</div>`).join('')||
        '<p>No elapsed gaps in this window.</p>'}
    </section>`+ledger
}
