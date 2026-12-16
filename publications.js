tabs.push('Published roster')
navIcons.push('schedule')
roles.forEach(r=>r[2].push(22))

let selectedPublication='',rosterDeadlineTimer
const rosterVersions=()=>db.publications||[]
const versionsFor=d=>rosterVersions().filter(v=>v.d===d)
const latestVersion=d=>versionsFor(d)[0]
const publicationManager=()=>role===1

function publicationSegment(x){
  const worker=db.staff[x.i],unit=db.units[x.u]
  return {id:x.id??'',employeeId:worker.id,employeeName:worker.n,unitId:unit?.id??'TRANSIT',
    location:unit?.name??'Transit',role:x.u===8?'Travel':'RN',a:x.a,b:x.b}
}
function captureRoster(d){
  const day=readDay(d)
  const segments=day.s.map(publicationSegment).sort((x,y)=>x.employeeId.localeCompare(y.employeeId)||x.a-y.a||x.b-y.b||x.unitId.localeCompare(y.unitId))
  const issues=[]
  for(const x of day.s){
    if(x.u===8)continue
    const p=db.staff[x.i]
    const errors=[credentialIssue(p,x.u,d,x.b),workforceConflict(p.id,d,x.a,x.b,true),calloutConflict(p.id,d,x.a,x.b)]
    for(const error of errors.filter(Boolean))issues.push(p.n+' · '+db.units[x.u].name+' · '+tm(x.a)+'–'+tm(x.b)+' · '+error)
  }
  for(const r of db.requests.filter(r=>r.d===d&&r.status==='Pending')){
    const review=assessShift(d,{i:staffIndex(r),u:r.u,a:r.a,b:r.b})
    issues.push((review.items.length?'Work-limit exception pending':'Shift request pending')+' · '+employee(r.employeeId)?.n)
  }
  for(const r of workforce().filter(workforcePending)){
    if(r.slots?.some(s=>s.d===d)||isLeave(r)&&workforceWindow(r,d))
      issues.push((isLeave(r)?'Leave decision pending':'Swap decision pending')+' · '+employee(r.owner)?.n)
  }
  for(const r of jobs().filter(r=>r.d===d&&!closed(r)))
    issues.push('Coverage request '+r.state.toLowerCase()+' · '+db.units[r.u].name+' · '+tm(r.a)+'–'+tm(r.b))

  for(const [u,unit] of db.units.entries()){
    for(const gap of plannedSpecialtyGaps(day,u))
      issues.push(unit.name+' · '+gap.skill+' · '+gap.n+' RN short · '+tm(gap.a)+'–'+tm(gap.b))
    const ticks=[420,...staffingReviewTicks(day,u)]
    const problem=ticks.find(t=>{const state=acuityStatus(day,u,t)?.state;return state&&state!=='Current'})
    if(problem!==undefined)
      issues.push(unit.name+' · Acuity '+acuityStatus(day,u,problem).state.toLowerCase()+' from '+tm(problem)+' · Charge Nurse review needed')
  }
  const vacancies=day.acu.flatMap((_,u)=>gaps(u,day.s,day).map(g=>({
    unitId:db.units[u].id,location:db.units[u].name,a:g.a,b:g.b,n:g.n
  })))
  return {segments,issues:issues.sort(),vacancies,demand:'Synthetic workload and saved assessments'}
}
const sameRoster=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const incompleteRoster=s=>Boolean(s.issues.length||s.vacancies.length)

function reviewSummary(s){
  return `<p>${s.segments.length} scheduled segments · ${s.vacancies.length} vacancy intervals · ${s.issues.length} review items</p>
    <p>Demand source · ${s.demand}</p>
    ${s.vacancies.map(v=>`<p>${esc(v.location)} · ${tm(v.a)}–${tm(v.b)} · ${v.n} RN short</p>`).join('')}
    ${s.issues.map(x=>`<p class=shortage>${esc(x)}</p>`).join('')}`
}
function approveRoster(){
  if(!publicationManager()||failed)return
  const d=date,review=captureRoster(d)
  const changes=publicationDiff({snapshot:review},latestVersion(d))
  modal('Review draft roster',`<p>${pretty(d)}</p>${reviewSummary(review)}
    <details><summary>Proposed assignments</summary>${publicationLines(review.segments,true)}</details>
    <details><summary>Changes from latest publication</summary>${changes}</details>
    ${incompleteRoster(review)?'<p>Publish with outstanding items only after recording a follow-up plan.</p>':''}`,()=>{
    if(failed||date!==d||!sameRoster(review,captureRoster(d)))return 'The draft changed. Review it again.'
    D.s.forEach(x=>x.id??=uuid())
    D.rosterApproval={snapshot:captureRoster(d),by:identity(role),at:new Date().toISOString()}
    persist('Roster draft reviewed · '+d,true)
  },'Approve draft')
}
const assignmentKey=x=>JSON.stringify([x.employeeId,x.unitId,x.location,x.role,x.a,x.b])
function assignmentChanges(next,previous,id){
  const own=rows=>rows.filter(x=>!id||x.employeeId===id)
  function difference(a,b){
    const remaining=own(b).map(assignmentKey)
    return own(a).filter(x=>{
      const i=remaining.indexOf(assignmentKey(x))
      if(i<0)return true
      remaining.splice(i,1)
      return false
    })
  }
  return {removed:difference(previous,next),added:difference(next,previous)}
}
const publicationTime=t=>new Date(t).toLocaleString()
const noticeState=(n,now=Date.now())=>{
  const last=n.history.at(-1).state
  return ['Delivered','Viewed'].includes(last)&&Date.parse(n.deadline)<=now?'Expired':last
}
function deliveredNotice(employeeId,at,hours){
  return {employeeId,deadline:new Date(Date.parse(at)+hours*3600000).toISOString(),
    history:['Sent','Delivered'].map(state=>({state,at,actor:identity(role)}))}
}
function publishRoster(){
  if(!publicationManager()||failed)return
  const d=date,approval=D.rosterApproval
  if(!approval||!sameRoster(approval.snapshot,captureRoster(d)))return showBlock('Review and approve the current draft before publishing.')
  const incomplete=incompleteRoster(approval.snapshot)
  modal('Publish roster',`<p>${pretty(d)} · Effective at 07:00 · ${incomplete?'Publish with outstanding items':'Ready to publish'}</p>
    <label>Response deadline in hours<input type=number name=hours min=1 max=168 required value="${noticeHours()}"></label>
    ${incomplete?'<label>Follow-up plan (synthetic)<input required maxlength=160 name=plan></label><p>Assigned to Central Staffing for review.</p>':''}`,v=>{
    const hours=+v.hours
    if(failed||date!==d||D.rosterApproval!==approval||!sameRoster(approval.snapshot,captureRoster(d)))
      return 'The draft changed. Review and approve it again.'
    if(!Number.isInteger(hours)||hours<1||hours>168)return 'Enter 1–168 hours.'
    if(incomplete&&!v.plan.trim())return 'Enter a follow-up plan for the outstanding items.'
    const prior=latestVersion(d)
    const before=prior?.snapshot.segments??[]
    const snapshot=structuredClone(approval.snapshot)
    const {removed,added}=assignmentChanges(snapshot.segments,before)
    const affected=new Set([...removed,...added].map(x=>x.employeeId))
    const at=new Date().toISOString()
    const version={id:uuid(),number:(prior?.number??0)+1,d,effective:stamp(d,420),snapshot,
      approvedBy:approval.by,approvedAt:approval.at,publishedBy:identity(role),publishedAt:at,
      notices:[...affected].map(id=>deliveredNotice(id,at,hours))}
    if(incomplete)version.followUp={owner:'Central Staffing',plan:v.plan.trim()}
    db.publications??=[]
    db.publications.unshift(version)
    delete D.rosterApproval
    selectedPublication=''
    persist('Published roster v'+version.number+' · '+d,true)
  },'Publish version')
}
function latestNoticeFor(d,id){
  for(const version of versionsFor(d)){
    const notice=version.notices.find(n=>n.employeeId===id)
    if(notice)return {notice,version}
  }
}
function staffRosterResponse(versionId,action){
  if(role!==4||failed)return
  const binding=latestNoticeFor(date,db.staff[selfId].id)
  if(!binding||binding.version.id!==versionId)return
  const {notice}=binding
  if(action==='Viewed'&&noticeState(notice)==='Delivered')return record('Viewed')
  if(!['Acknowledged','Declined'].includes(action)||noticeState(notice)!=='Viewed')return
  if(action==='Acknowledged')return record(action)
  modal('Decline roster change','<label>Reason (synthetic)<input required name=reason maxlength=120></label>',v=>{
    if(!v.reason.trim())return 'Enter a reason.'
    if(noticeState(notice)!=='Viewed')return 'The response deadline has passed.'
    record(action,v.reason.trim())
  },'Confirm decline')

  function record(state,reason){
    const event={state,at:new Date().toISOString(),actor:identity(role)}
    if(reason)event.reason=reason
    notice.history.push(event)
    persist('Roster response · v'+binding.version.number+' · '+state,true)
  }
}
function retryRosterResponse(id){
  if(failed||!(coordinator()||publicationManager()))return
  const binding=latestNoticeFor(date,id)
  if(!binding||!['Expired','Declined'].includes(noticeState(binding.notice)))return
  const {notice,version}=binding
  modal('Retry roster acknowledgment',`<p>${nurseName(id)} · Version ${version.number}</p>
    <label>New response deadline in hours<input type=number name=hours min=1 max=168 required value="${noticeHours()}"></label>`,v=>{
    const hours=+v.hours
    if(!Number.isInteger(hours)||hours<1||hours>168)return 'Enter 1–168 hours.'
    if(failed||latestNoticeFor(date,id)?.notice!==notice)return 'A newer roster change is available.'
    const at=new Date().toISOString()
    if(noticeState(notice)==='Expired')notice.history.push({state:'Expired',at:notice.deadline,actor:'Response deadline'})
    const retry=deliveredNotice(id,at,hours)
    notice.deadline=retry.deadline
    notice.history.push(...retry.history)
    persist('Roster acknowledgment retried · v'+version.number+' · '+id,true)
  },'Send reminder')
}
function publicationLines(rows,showName){
  return rows.map(x=>`<p>${showName?esc(x.employeeName)+' · ':''}${esc(x.location)} · ${x.role} · ${tm(x.a)}–${tm(x.b)}</p>`).join('')||'<p>None</p>'
}
function publicationDiff(version,previous,id){
  const {removed,added}=assignmentChanges(version.snapshot.segments,previous?.snapshot.segments??[],id)
  if(!removed.length&&!added.length)return '<p>No assignment changes.</p>'
  return `<div class=pair><div><h3>Removed</h3>${publicationLines(removed,!id)}</div>
    <div><h3>Added</h3>${publicationLines(added,!id)}</div></div>`
}
function noticeHistory(n){
  return `<details><summary>Response history</summary>${n.history.map(h=>
    `<p>${h.state} · ${publicationTime(h.at)} · ${esc(h.actor)}${h.reason?' · '+esc(h.reason):''}</p>`).join('')}</details>`
}
function staffPublication(version,versions,archive){
  const id=db.staff[selfId].id,binding=archive?{notice:version.notices.find(n=>n.employeeId===id),version}:latestNoticeFor(date,id)
  const notice=binding?.notice,changed=binding?.version
  const status=notice?noticeState(notice):''
  const baseline=versions.find(v=>v.number<version.number&&v.notices.some(n=>n.employeeId===id&&n.history.some(h=>h.state==='Acknowledged')))
  const actions=archive?'':status==='Delivered'?`<button onclick="staffRosterResponse('${changed.id}','Viewed')">Review changes</button>`:
    status==='Viewed'?`<button class=primary onclick="staffRosterResponse('${changed.id}','Acknowledged')">Acknowledge changes</button>
      <button onclick="staffRosterResponse('${changed.id}','Declined')">Decline changes</button>`:''
  return `<section class="pad next"><h2>My published shifts</h2>${publicationLines(version.snapshot.segments.filter(x=>x.employeeId===id),false)}</section>
    ${notice?`<section class="pad next"><h2>Roster response · ${status}</h2><p>Change in version ${changed.number} · Reply by ${publicationTime(notice.deadline)}</p>
    ${actions}${noticeHistory(notice)}
    ${status==='Delivered'&&!archive?'':`<h3>Changes since ${baseline?'version '+baseline.number:'your previous roster'}</h3>
      ${publicationDiff(version,baseline??versions.find(v=>v.number===changed.number-1),id)}`}</section>`:''}`
}
function rosterPublicationBoard(){
  const versions=versionsFor(date),latest=versions[0]
  const selected=versions.find(v=>v.id===selectedPublication)||latest
  const archive=selected!==latest
  const manager=publicationManager()
  const draft=manager?captureRoster(date):null
  const reviewed=manager&&D.rosterApproval&&sameRoster(draft,D.rosterApproval.snapshot)
  const matchesLatest=manager&&latest&&sameRoster(draft,latest.snapshot)
  return `${manager?`<section class="pad next"><div class=row><h2>Planning draft</h2><span class=badge>${reviewed?'Approved':matchesLatest?'Matches published roster':'Needs review'}</span>
    <button class=right onclick="approveRoster()">Review draft</button>
    <button class=primary onclick="publishRoster()" ${reviewed?'':'disabled'}>Publish roster</button></div>
    <small>${draft.vacancies.length} vacancy intervals · ${draft.issues.length} review items</small></section>`:''}
    ${versions.length?`<div class="row pad"><label>Roster version <select aria-label="Roster version" onchange="selectedPublication=this.value;render()">
      ${versions.map(v=>opt(v.id,'Version '+v.number+(v===latest?' · Latest':''),selected.id)).join('')}</select></label></div>
    <p class=pad>Effective ${pretty(selected.d)} at 07:00 · Published ${publicationTime(selected.publishedAt)} by ${esc(selected.publishedBy)}</p>
    ${role===4?staffPublication(selected,versions,archive):`
    <section class="pad next"><h2>Version ${selected.number} · ${selected.followUp?'Outstanding items':'Reviewed roster'}</h2>
      ${selected.followUp?`<p>${selected.followUp.owner} · ${esc(selected.followUp.plan)}</p>`:''}
      <details><summary>Published assignments</summary>${publicationLines(selected.snapshot.segments,true)}</details>
      <details><summary>Changes from previous version</summary>${publicationDiff(selected,versions.find(v=>v.number===selected.number-1))}</details>
      <details><summary>Review at publication</summary>${reviewSummary(selected.snapshot)}</details>
    </section>
    <section class="pad next"><h2>Acknowledgments</h2>
      ${responseQueue(selected,archive)}</section>`}`:'<p class=pad>No roster has been published for this date.</p>'}`
}
function responseQueue(version,archive){
  const bindings=archive?version.notices.map(notice=>({version,notice})):
    [...new Set(versionsFor(version.d).flatMap(v=>v.notices.map(n=>n.employeeId)))].map(id=>latestNoticeFor(version.d,id))
  return bindings.map(({version:v,notice:n})=>{
    const state=noticeState(n),delivered=n.history.findLast(e=>e.state==='Delivered')
    return `<div class=list><div class=row><b>${nurseName(n.employeeId)}</b><span class="badge ${state==='Expired'?'warn':''}">${state}</span>
      <small>Version ${v.number} · Last delivered ${publicationTime(delivered.at)}</small></div>
      ${!archive&&['Expired','Declined'].includes(state)?`<p>Central Staffing follow-up</p>
        ${coordinator()||publicationManager()?`<button onclick="retryRosterResponse('${n.employeeId}')">Retry acknowledgment</button>`:''}`:''}
      ${noticeHistory(n)}</div>`
  }).join('')||'<p>No acknowledgments were requested.</p>'
}
function publicationAlerts(){
  if(role===4){
    const id=db.staff[selfId].id
    const dates=[...new Set(rosterVersions().map(v=>v.d))]
    const pending=dates.map(d=>latestNoticeFor(d,id)).filter(x=>x&&['Delivered','Viewed'].includes(noticeState(x.notice)))
    const first=pending[0]
    return first?`<section class="row pad next"><b>${pending.length} roster changes awaiting you</b>
      <button onclick="date='${first.version.d}';selectedPublication='';go(22)">Review published roster</button></section>`:''
  }
  if(!(coordinator()||publicationManager()))return ''
  const affected=new Map()
  for(const v of rosterVersions()){
    for(const n of v.notices){
      const key=v.d+' '+n.employeeId
      if(!affected.has(key))affected.set(key,{v,n})
    }
  }
  const overdue=[...affected.values()].filter(({n})=>noticeState(n)==='Expired')
  return overdue.length?`<section class="row pad next"><b>${overdue.length} overdue roster acknowledgments</b>
    <button onclick="date='${overdue[0].v.d}';selectedPublication='';go(22)">Review responses</button></section>`:''
}

function refreshRosterDeadline(){
  clearTimeout(rosterDeadlineTimer)
  if(tab!==7&&tab!==22)return
  const now=Date.now(),deadlines=rosterVersions().flatMap(v=>v.notices)
    .filter(n=>['Delivered','Viewed'].includes(noticeState(n,now))).map(n=>Date.parse(n.deadline))
  if(!deadlines.length)return
  rosterDeadlineTimer=setTimeout(check,Math.min(2147483647,Math.max(0,deadlines.reduce((left,right)=>Math.min(left,right),Infinity)-now+25)))
  function check(){
    if(dlg.open){rosterDeadlineTimer=setTimeout(check,30000);return}
    if(tab===7||tab===22)render()
  }
}
