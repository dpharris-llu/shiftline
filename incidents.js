tabs.push('Incidents')
navIcons.push('alert')
for(const i of [0,1,2,3,5])roles[i][2].push(26)

const incidentRows=()=>db.incidents??[]
const canTrackIncident=()=>[0,1,2,3].includes(role)
const incidentOwner=roleId=>({role:roleId,name:identity(roleId)})
const incidentOpen=r=>r.status!=='Resolved'
const incidentReporter=()=>({role,name:identity(role)})
const incidentLogLabel={
  Opened:'Opened',Delivered:'In-app notice delivered',Failed:'Delivery failed',Escalated:'Escalated',
  Acknowledged:'Acknowledged',Action:'Action recorded',Evidence:'Evidence updated',Resolved:'Resolved',Overdue:'Deadline missed'
}
const incidentFor=id=>incidentRows().find(r=>r.id===id)
const incidentDue=(now,minutes)=>new Date(now+minutes*60000).toISOString()
let selectedIncident='',incidentTimer

function incidentEvent(r,kind,fields={},actor=identity(role),now=Date.now()){
  r.history.push({kind,actor,at:new Date(now).toISOString(),...fields})
}
function deliverIncident(r,recipient=r.owner,actor=identity(role),now=Date.now()){
  incidentEvent(r,'Delivered',{recipient},actor,now)
}
function nextIncidentOwner(r){
  if(!r.route)return r.owner.role===5?null:incidentOwner(r.owner.role===3?5:3)
  const next=r.route[r.route.indexOf(r.owner.role)+1]
  return next===undefined?null:incidentOwner(next)
}
function escalateIncident(r,note,actor=identity(role),now=Date.now()){
  const next=nextIncidentOwner(r)
  if(!next){
    incidentEvent(r,'Overdue',{recipient:r.owner,note},actor,now)
    return
  }
  r.owner=next
  r.deadline=incidentDue(now,r.responseMinutes)
  r.status='Open'
  incidentEvent(r,'Escalated',{recipient:next,note},actor,now)
  deliverIncident(r,next,actor,now)
}
function pendingIncidentDeadline(r){
  return incidentOpen(r)&&!(!nextIncidentOwner(r)&&r.history.some(h=>h.kind==='Overdue'))
}
function refreshIncidentDeadline(){
  clearTimeout(incidentTimer)
  if(failed||!db||!incidentRows().some(pendingIncidentDeadline))return
  const nearest=incidentRows().filter(pendingIncidentDeadline).reduce((earliest,r)=>Math.min(earliest,Date.parse(r.deadline)),Infinity)
  incidentTimer=setTimeout(processIncidentDeadlines,Math.max(0,nearest-Date.now()))
}
function processIncidentDeadlines(){
  if(failed)return
  if(dlg.open){
    incidentTimer=setTimeout(processIncidentDeadlines,1000)
    return
  }
  const now=Date.now()
  const due=incidentRows().filter(r=>pendingIncidentDeadline(r)&&Date.parse(r.deadline)<=now)
  if(!due.length){refreshIncidentDeadline();return}
  for(const r of due)escalateIncident(r,'Response deadline elapsed with the incident still open.','Deadline monitor',now)
  saveNetwork(true)
  writeQueue.then(()=>{
    if(failed)return restoreSavedNetwork()
    render()
  })
}
function openIncident(id){
  const r=incidentFor(id)
  if(!r||role===4)return
  selectedIncident=id
  if(date!==r.d||atMinute<r.latestEvidence.t)atMinute=r.latestEvidence.t
  date=r.d
  go(26)
}
function incidentTitle(r){
  return r.skill?r.kind+' · '+r.skill:r.kind
}

function trackIncident(kind,u,a=atMinute,b,skill){
  if(!canTrackIncident()||failed||!db.units[u])return
  const mode=incidentTypes[kind]
  if(!mode||mode==='manual')return
  let episodeStart=a
  if(mode==='live'){
    const gap=trackedLiveGap(u,skill)
    if(gap?.kind!==kind)return showBlock('There is no current live shortage for this requirement.')
    a=gap.a
    episodeStart=trackedLiveGap(u,skill,420).a
  }
  const draft={kind,d:date,unitId:db.units[u].id,a}
  if(b!==undefined)draft.b=b
  if(skill)draft.skill=skill
  if(mode==='planned'&&!(a>=420&&a<b&&b<=1860))return
  const evidence=incidentEvidence(draft,atMinute)
  if(mode==='acuity'?evidence.acuity==='Current'||!staffingPolicy(u):!evidence.missing)
    return showBlock('The board no longer shows this issue.')
  const previous=incidentRows().find(r=>incidentOpen(r)&&r.d===draft.d&&r.unitId===draft.unitId&&r.kind===kind&&r.skill===skill&&
    (mode!=='planned'||intersects(a,b,r.a,r.b))&&(mode!=='live'||r.a>=episodeStart))
  if(previous){
    selectedIncident=previous.id
    tab=26
    if(mode==='planned'&&atMinute>=previous.latestEvidence.t&&(a<previous.a||b>previous.b)){
      previous.a=Math.min(a,previous.a)
      previous.b=Math.max(b,previous.b)
      previous.latestEvidence=incidentEvidence(previous,atMinute)
      incidentEvent(previous,'Evidence',{evidence:previous.latestEvidence,note:'Projected shortage window expanded.'})
      return persist('Incident window updated · '+previous.id,true)
    }
    const latest=incidentEvidence(previous,atMinute)
    if(captureIncidentEvidence(previous,latest))persist('Incident evidence updated · '+previous.id,true)
    else openIncident(previous.id)
    return
  }
  const urgent=mode!=='planned'
  newIncident(draft,evidence,urgent)
}
function newIncident(draft,evidence,urgent,note){
  const now=Date.now(),policy=hospitalPolicy('escalation')
  const responseMinutes=urgent?policy.urgentMinutes:policy.routineMinutes
  const first=urgent?policy.urgentOwner:policy.routineOwner
  const route=[...new Set([first,policy.backup,policy.final])]
  const r={...draft,id:uuid(),severity:urgent?'Urgent':'Routine',status:'Open',responseMinutes,route,
    owner:incidentOwner(first),deadline:incidentDue(now,responseMinutes),reportedBy:incidentReporter(),openedAt:new Date(now).toISOString(),
    initialEvidence:evidence,latestEvidence:evidence,history:[]}
  const details={evidence}
  if(note)details.note=note
  incidentEvent(r,'Opened',details)
  deliverIncident(r)
  if(incidentTypes[r.kind]==='live'&&policy.liveCopy>=0&&policy.liveCopy!==first)deliverIncident(r,incidentOwner(policy.liveCopy))
  db.incidents??=[]
  db.incidents.unshift(r)
  selectedIncident=r.id
  tab=26
  persist('Incident opened · '+incidentTitle(r),true)
}
function reportException(){
  if(failed||!canTrackIncident())return
  const d=date,t=atMinute
  modal('Report operational exception',sel('Affected unit','u',units(0))+
    sel('Severity','severity',opt('Routine','Routine','Routine')+opt('Urgent','Urgent','Routine'))+
    '<label>Exception details <input name=note required maxlength=160 placeholder="Synthetic details"></label>',v=>{
    if(failed||d!==date||!canTrackIncident())return 'Open a new exception report.'
    const note=v.note.trim(),unit=db.units[+v.u]
    if(!unit||!note||note.length>160)return 'Select a unit and enter synthetic details.'
    newIncident({kind:'Operational exception',d,unitId:unit.id,a:t},{t},v.severity==='Urgent',note)
  },'Open exception')
}
function captureIncidentEvidence(r,evidence){
  const prior=r.latestEvidence
  if(evidence.t<prior.t)return false
  const {t,...old}=prior,{t:current,...next}=evidence
  if(JSON.stringify(old)===JSON.stringify(next))return false
  r.latestEvidence=evidence
  incidentEvent(r,'Evidence',{evidence})
  return true
}
function canResolveIncident(r){
  return role===r.owner.role||[1,3].includes(role)||role===2&&['live','acuity'].includes(incidentTypes[r.kind])
}
function incidentCloseIssue(r,evidence){
  if(evidence.t<Math.max(r.a,r.latestEvidence.t))return 'Set board time to the latest observation or later.'
  if(incidentTypes[r.kind]==='acuity'){
    if(evidence.acuity!=='Current'||!evidence.reviewId||evidence.reviewId===r.initialEvidence.reviewId)
      return 'Record a new current acuity verification before closing.'
  }else if(evidence.missing)return incidentTypes[r.kind]==='live'?
    'The live coverage gap is still open. Confirm care coverage before closing.':'Projected coverage remains short in the tracked interval.'
  return ''
}
function incidentAction(id,action){
  const r=incidentFor(id)
  if(failed||!r||!incidentOpen(r)||r.d!==date)return
  const owner=role===r.owner.role
  if(action==='ack'&&owner&&r.status==='Open'){
    r.status='Acknowledged'
    incidentEvent(r,'Acknowledged',{recipient:r.owner})
    return persist('Incident acknowledged · '+r.id,true)
  }
  if(action==='refresh'&&canTrackIncident()){
    const evidence=incidentEvidence(r,atMinute)
    if(atMinute<r.latestEvidence.t)return showBlock('Set board time to the latest observation or later.')
    if(captureIncidentEvidence(r,evidence))return persist('Incident evidence updated · '+r.id,true)
    return showBlock('Current evidence matches the last recorded observation.')
  }
  if(action==='resolve'&&!canResolveIncident(r))return
  if(['failure','action','escalate'].includes(action)&&!owner)return
  if(!['resolve','failure','action','escalate'].includes(action))return
  if(['failure','escalate'].includes(action)&&!nextIncidentOwner(r))return
  const titles={resolve:'Resolve incident',failure:'Record delivery failure',action:'Record incident action',escalate:'Escalate incident'}
  const ownerAtOpen=r.owner.role
  const lastEvidence=incidentEvidence(r,atMinute)
  const issue=action==='resolve'?incidentCloseIssue(r,lastEvidence):''
  if(issue)return showBlock(issue)
  modal(titles[action],`<p>${incidentTitle(r)} · ${U[incidentUnit(r)]}</p>
    <label>${action==='resolve'?'Resolution evidence':'Details'} <input name=note maxlength=160 required placeholder="Synthetic details"></label>
    ${action==='action'?'<label>Estimated arrival (optional) <input type=time name=estimate></label>':''}`,v=>{
    if(failed||date!==r.d||!incidentOpen(r)||r.owner.role!==ownerAtOpen||
      (action==='resolve'?!canResolveIncident(r):role!==r.owner.role))return 'The incident changed. Reopen the action.'
    const note=v.note.trim()
    if(!note||note.length>160)return 'Enter synthetic details of 1–160 characters.'
    if(action==='resolve'){
      const evidence=incidentEvidence(r,atMinute),block=incidentCloseIssue(r,evidence)
      if(block)return block
      r.status='Resolved'
      r.latestEvidence=evidence
      incidentEvent(r,'Resolved',{note,evidence})
    }else if(action==='failure'){
      incidentEvent(r,'Failed',{recipient:r.owner,note})
      escalateIncident(r,'Delivery failed. Routed to the backup.')
    }else if(action==='escalate')escalateIncident(r,note)
    else{
      const estimate=v.estimate?min(v.estimate):null
      if(estimate!==null&&!(estimate>=420&&estimate<1860))return 'Enter an estimated arrival within this staffing date.'
      incidentEvent(r,'Action',estimate===null?{note}:{note,estimate})
    }
    persist(titles[action]+' · '+r.id,true)
  },titles[action])
}
function incidentRequest(id){
  const r=incidentFor(id)
  if(!r||!incidentOpen(r)||r.d!==date||!['live','planned'].includes(incidentTypes[r.kind]))return
  const a=Math.max(atMinute,r.a),b=r.b??Math.min(1860,a+60)
  if(a>=b)return showBlock('The tracked interval ended. Review the remaining gap on the coverage board.')
  newJob(incidentUnit(r),a,b,r.d,r.skill,id)
}

function incidentAudits(r){
  return `<details><summary>Incident history · ${r.history.length} events</summary>${r.history.map(e=>
    `<p><b>${incidentLogLabel[e.kind]}</b> · ${esc(e.actor)} · ${publicationTime(e.at)}
      ${e.recipient?' · '+esc(e.recipient.name):''}${e.note?' · '+esc(e.note):''}
      ${e.estimate===undefined?'':' · Estimated arrival '+tm(e.estimate)}
      ${e.evidence?'<br>'+incidentEvidenceText(r,e.evidence):''}</p>`).join('')}</details>`
}
function incidentEvidenceText(r,e){
  const mode=incidentTypes[r.kind]
  if(mode==='acuity')return `Acuity ${e.acuity.toLowerCase()} · ${e.need} RNs needed${e.floor===null?'':' · Verified floor '+e.floor}`
  if(mode==='manual')return 'Observation at '+tm(e.t)
  const specialty=r.skill?` · ${r.skill}: ${e.missing} short`:''
  return `${e.available} / ${e.need} RNs ${mode==='live'?'confirmed':'projected'}${specialty} ·
    ${e.minutes} ${r.skill?'specialty ':''}RN-min ${mode==='live'?'uncovered through '+tm(e.t):'projected short in the tracked interval'}`
}
function incidentCard(r){
  const active=incidentOpen(r),owner=r.owner.role===role
  const actions=(key,label)=>`<button onclick="incidentAction('${r.id}','${key}')">${label}</button>`
  const linked=jobs().filter(j=>j.incidentId===r.id)
  return `<section class="pad next" id="incident-${r.id}">
    <div class=row><h2>${incidentTitle(r)} · ${U[incidentUnit(r)]}</h2><span class="badge ${active?'warn':''}">${r.status}</span></div>
    <p>${pretty(r.d)} · ${tm(r.a)}${r.b?'–'+tm(r.b):''} · ${r.severity} · Owner ${esc(r.owner.name)}</p>
    ${active?`<p>Response due ${publicationTime(r.deadline)}${Date.parse(r.deadline)<=Date.now()?' · Overdue':''}</p>`:''}
    <p>${incidentEvidenceText(r,r.latestEvidence)}</p>
    ${linked.length?`<details open><summary>Linked staffing requests</summary>${linked.map(j=>
      `<p>${tm(j.a)}–${tm(j.b)} · ${j.state}${j.arrival?' · Care accepted '+tm(j.arrival):''}</p>`).join('')}
      <button class=link onclick="go(15)">Open staffing requests</button></details>`:''}
    ${active?`<div class=row>
      ${owner&&r.status==='Open'?actions('ack','Acknowledge incident'):''}
      ${owner?actions('action','Record action'):''}
      ${owner&&nextIncidentOwner(r)?actions('failure','Report delivery failure')+actions('escalate','Escalate'):''}
      ${canTrackIncident()&&incidentTypes[r.kind]!=='manual'?actions('refresh','Update evidence'):''}
      ${canResolveIncident(r)?actions('resolve','Resolve incident'):''}
      ${(lead()||coordinator())&&['live','planned'].includes(incidentTypes[r.kind])?`<button onclick="incidentRequest('${r.id}')">Request coverage</button>`:''}</div>`:''}
    ${incidentAudits(r)}</section>`
}
function incidentBoard(){
  if(role===4)return ''
  const rows=incidentRows().filter(r=>r.d===date).sort((a,b)=>Number(incidentOpen(b))-Number(incidentOpen(a))||
    Number(b.id===selectedIncident)-Number(a.id===selectedIncident))
  const outside=incidentRows().filter(r=>incidentOpen(r)&&r.d!==date)
  return `<section class="planbar row pad">${timeControls()}
    ${canTrackIncident()?'<button class="primary right" onclick="reportException()">Report exception</button>':''}</section>
    ${outside.length?`<details class=list><summary>${outside.length} open on other staffing dates</summary>${outside.map(r=>
      `<button class="list wide" onclick="openIncident('${r.id}')">${pretty(r.d)} · ${U[incidentUnit(r)]} · ${incidentTitle(r)}</button>`).join('')}</details>`:''}
    ${rows.map(incidentCard).join('')||'<p class=pad>No tracked incidents for this date. Track a gap from a coverage board or report an operational exception here.</p>'}`
}
function incidentNotifications(){
  if(role===4)return ''
  const relevant=incidentRows().filter(r=>incidentOpen(r)&&(r.owner.role===role||
    r.owner.role===2&&role===3&&incidentTypes[r.kind]==='live'))
  if(!relevant.length)return ''
  return `<section class="pad row next"><b>${relevant.length} open incident${relevant.length===1?'':'s'} · In-app notices</b>
    <button class="right" onclick="openIncident('${relevant[0].id}')">Review incidents</button></section>`
}
