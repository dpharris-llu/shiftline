// Hospital award order is separate from the worker's bargaining-unit coverage.
// Apply this policy only to staffing offers and competing marketplace bids.
const priorityGroups={
  home:'Home unit below weekly target',part:'Part-time',regular:'Full-time',
  pool:'Float pool',perDiem:'Per diem',extra:'Additional overtime',agency:'Traveler',move:'On-duty transfer'
}
const priorityModes={off:'Off',strict:'Follow order',exception:'Manager may override with a reason'}
const priorityTies={seniority:'Earlier seniority date',hours:'Fewer weekly minutes'}
const defaultPriority={mode:'off',order:Object.keys(priorityGroups),tie:'seniority',clause:'Sample § 6.1',version:0,effective:'0001-01-01'}
function priorityAt(d){
  return (db.shiftPriorities??[]).reduce((p,row)=>row.effective<=d&&row.effective>=p.effective?row:p,defaultPriority)
}
function priorityPolicyRow(){
  const p=priorityAt(date)
  return `<div class="list row"><div><b>Shift assignment priority</b>
    <p>${priorityModes[p.mode]} · ${p.version?'Revision '+p.version:'No saved revision'}</p>
    ${p.mode==='off'?'':`<small>${esc(p.clause)} · ${priorityTies[p.tie]} first within each group</small>`}
    </div>${canApproveWork()?'<button class=right onclick="editShiftPriority()">Edit shift priority</button>':''}</div>`
}
function editShiftPriority(){
  if(!canApproveWork()||failed)return
  const p=priorityAt(date)
  const choices=(items,selected)=>Object.entries(items).map(([k,t])=>opt(k,t,selected)).join('')
  modal('Shift assignment priority',`<p>${esc(db.name)} · All eligible staffing candidates and competing marketplace applicants.</p>
    <label>Effective staffing date<input type=date name=effective required value="${date}"></label>
    <label>Priority clause<input name=clause required maxlength=60 value="${esc(p.clause)}"></label>`+
    sel('Enforcement','mode',choices(priorityModes,p.mode))+sel('First tie-breaker','tie',choices(priorityTies,p.tie))+
    '<p>Use each group once. Transfers and travelers have separate groups. For other pickups, overtime takes precedence over home unit and employment type.</p>'+
    p.order.map((k,i)=>sel('Priority '+(i+1),'group'+i,choices(priorityGroups,k))).join('')+
    '<p>Both tie-breakers apply, followed by employee ID. Missing seniority dates sort last when dates are compared. Set dates and weekly targets in Nurses.</p>',v=>{
      if(!canApproveWork()||failed)return 'A Nurse Manager must save this policy.'
      const order=p.order.map((_,i)=>v['group'+i])
      if(new Set(order).size!==p.order.length||!order.every(k=>Object.hasOwn(priorityGroups,k)))return 'Use each group exactly once.'
      if(!validPriorityDate(v.effective)||!Object.hasOwn(priorityModes,v.mode)||!Object.hasOwn(priorityTies,v.tie)||
        !v.clause?.trim()||v.clause.trim().length>60)return 'Check the effective date, clause and policy choices.'
      const revisions=db.shiftPriorities??=[]
      const version=(revisions.at(-1)?.version??0)+1
      revisions.push({version,effective:v.effective,mode:v.mode,tie:v.tie,clause:v.clause.trim(),order})
      persist('Shift priority revision '+version+' · Effective '+v.effective,true)
    },'Save priority')
}
function validPriorityDate(d){
  return /^\d{4}-\d\d-\d\d$/.test(d)&&d>='0001-01-01'&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
}
function priorityProfile(p){
  if(!canApproveWork())return ''
  return `<fieldset><legend>Shift priority</legend>
    <label>Seniority date<input type=date name=seniorityDate max="${todayKey()}" value="${esc(p.seniorityDate??'')}"></label>
    <label>Home unit<select name=homeUnit>${opt('','Unspecified',p.homeUnit??'')+
      db.units.map(x=>opt(x.id,x.name,p.homeUnit)).join('')}</select></label>
    <label>Contracted hours per week<input type=number name=targetHours min=0 max=168 step=0.25 value="${p.targetMinutes==null?'':p.targetMinutes/60}"></label>
    <small>Leave unknown values blank. Home-unit priority requires a qualified home unit and a target.</small></fieldset>`
}
function profilePriorityError(v,skills){
  if(!canApproveWork())return ''
  if(v.seniorityDate&&(!validPriorityDate(v.seniorityDate)||v.seniorityDate>todayKey()))return 'Enter a valid seniority date through today.'
  if(v.homeUnit&&!skills.some(u=>db.units[u]?.id===v.homeUnit))return 'Select a qualified home unit.'
  if(v.targetHours&&!(+v.targetHours>=0&&+v.targetHours<=168&&Number.isInteger(+v.targetHours*4)))return 'Use quarter hours from 0 to 168.'
  return ''
}
function updatePriorityProfile(p,v){
  if(!canApproveWork())return
  for(const key of ['seniorityDate','homeUnit']){
    if(v[key])p[key]=v[key]
    else delete p[key]
  }
  if(v.targetHours)p.targetMinutes=+v.targetHours*60
  else delete p.targetMinutes
}
// Reuse the staffing week and combined actual/scheduled duty, including relief.
// Cache each day's roster for a single comparison only.
function priorityCandidate(r,i,transfer,work,agreement,days){
  const worker=db.staff[i],start=weekStartDay(r.d)
  let minutes=0
  for(let n=0;n<7;n++){
    const key=plus(start,n)
    if(!days.has(key))days.set(key,readDay(key))
    const day=days.get(key)
    minutes+=combinedDuty(day,day.s,i).minutes
  }
  const addedOT=!transfer&&Boolean(cbaOvertime(agreement)||work?.items.length||minutes+r.b-r.a>payrollThreshold())
  const home=worker.homeUnit===db.units[r.u].id&&minutes<worker.targetMinutes
  const group=transfer?'move':worker.kind==='Traveler'?'agency':addedOT?'extra':home?'home':
    ({'Part-time':'part','Full-time':'regular','Per diem':'perDiem','Float pool':'pool'})[worker.kind]
  return {employeeId:worker.id,name:worker.n,group,minutes,addedOT,seniorityDate:worker.seniorityDate??null,
    targetMinutes:worker.targetMinutes??null,homeUnit:worker.homeUnit??null,kind:worker.kind}
}
function comparePriority(a,b,p){
  const group=p.order.indexOf(a.group)-p.order.indexOf(b.group)
  const dates=Number(!a.seniorityDate)-Number(!b.seniorityDate)||(a.seniorityDate??'').localeCompare(b.seniorityDate??'','en')
  const hours=a.minutes-b.minutes
  return group||(p.tie==='seniority'?dates||hours:hours||dates)||a.employeeId.localeCompare(b.employeeId,'en')
}
function priorityLabel(c,p){
  const target=c.targetMinutes===null?'':' / '+ +(c.targetMinutes/60).toFixed(2)+' h target'
  return `Group ${p.order.indexOf(c.group)+1} · ${priorityGroups[c.group]} · ${workHours(c.minutes)} this week${target} · Seniority ${c.seniorityDate??'unknown'}`
}
function priorityReview(policy,selected,eligible){
  const ranked=[...eligible].sort((a,b)=>comparePriority(a,b,policy))
  const position=ranked.findIndex(c=>c.employeeId===selected.employeeId)+1
  return {policy,selected,first:ranked[0],position,count:ranked.length,ranked}
}
function outsidePriority(review){return review&&review.position>(review.openings??1)}
function priorityDenied(review){
  return outsidePriority(review)&&(review.policy.mode!=='exception'||!canApproveWork())
}
function priorityExplanation(a,b,p){
  if(a.group!==b.group)return priorityGroups[a.group]+' outranks '+priorityGroups[b.group]+'.'
  if(a.minutes!==b.minutes&&(p.tie==='hours'||a.seniorityDate===b.seniorityDate))return 'Fewer weekly minutes.'
  if(a.seniorityDate!==b.seniorityDate)return b.seniorityDate?'Earlier seniority date.':'Seniority on file.'
  return 'Employee ID breaks the tie.'
}
function prioritySummary(review,fields=false){
  if(!review||![0,1,3].includes(role))return ''
  const {policy:p,first,selected,position,count}=review
  return `<div class="priorityReview"><b>Priority ${position} of ${count}</b> · ${esc(p.clause)} · Rev ${p.version}
    ${review.openings?`<p>${review.openings} open at ${tm(review.contestedAt)}</p>`:''}
    <p>${esc(selected.name)} · ${esc(priorityLabel(selected,p))}</p>
    ${position>1?`<p>First in order · ${esc(first.name)} · ${esc(priorityLabel(first,p))}</p>`:''}
    <small>${priorityTies[p.tie]} first within a group, then ${p.tie==='hours'?'seniority':'weekly minutes'}, then employee ID.</small>
    ${review.count>1?`<details><summary>Why this order?</summary>
      ${review.ranked.map((c,i)=>`<p><b>${i+1}. ${esc(c.name)}</b> · ${esc(c.employeeId)}<br>${esc(priorityLabel(c,p))}
        ${i?'<br><small>First candidate’s advantage · '+esc(priorityExplanation(first,c,p))+'</small>':''}</p>`).join('')}</details>`:''}
    ${review.overtimeReason?`<p>Overtime reason · ${esc(review.overtimeReason)}</p>`:''}
    ${review.actor?`<p>${esc(review.actor)} · ${new Date(review.at).toLocaleString()}${review.reason?' · Override · '+esc(review.reason):''}</p>`:
      priorityDenied(review)?`<p class=danger>${p.mode==='strict'?'Choose the first eligible nurse.':'A Nurse Manager must document an exception.'}</p>`:
      fields&&outsidePriority(review)?'<label>Priority override reason<input name=priorityReason maxlength=150 required></label>':''}</div>`
}
function priorityError(initial,current,v){
  if(JSON.stringify(initial)!==JSON.stringify(current))return 'Priority changed. Reopen and review the current order.'
  if(!outsidePriority(current))return ''
  if(priorityDenied(current))return 'Choose the first eligible nurse or review the priority policy.'
  if(!v.priorityReason?.trim()||v.priorityReason.trim().length>150)return 'Document the priority override in 1–150 characters.'
  return ''
}
function recordPriority(review,v){
  return structuredClone({...review,actor:identity(role),at:new Date().toISOString(),
    reason:outsidePriority(review)?v.priorityReason.trim():''})
}
// Only compare bids competing for the same remaining capacity. Split at each
// change in demand or bid boundary so disjoint partial bids never add together.
function pickupPriority(r){
  const policy=priorityAt(r.d)
  if(!r.pickup||policy.mode==='off')return null
  const days=new Map(),entries=[]
  for(const bid of db.requests){
    if(!bid.pickup||bid.status!=='Pending'||bid.d!==r.d||bid.u!==r.u||!intersects(r.a,r.b,bid.a,bid.b))continue
    const agreement=pickupAgreement(bid)
    if(invalid(bid,agreement))continue
    const i=staffIndex(bid),work=assessShift(bid.d,{i,u:bid.u,a:bid.a,b:bid.b})
    entries.push({bid,c:priorityCandidate(bid,i,false,work,agreement,days)})
  }
  const selected=entries.find(e=>e.bid===r)?.c
  if(!selected)return null
  const day=readDay(r.d)
  let result=priorityReview(policy,selected,[selected])
  for(const gap of gaps(r.u,day.s,day)){
    const a=Math.max(r.a,gap.a),b=Math.min(r.b,gap.b)
    if(a>=b)continue
    for(const t of new Set([a,...entries.map(e=>e.bid.a).filter(t=>t>a&&t<b)])){
      const here=entries.filter(e=>e.bid.a<=t&&t<e.bid.b).map(e=>e.c)
      const review=priorityReview(policy,selected,here)
      if(review.position>gap.n)return {...review,contestedAt:t,openings:gap.n}
      if(here.length>result.count)result={...review,contestedAt:t,openings:gap.n}
    }
  }
  return result
}

function offerPriority(r,choices,i){
  const policy=priorityAt(r.d)
  if(policy.mode==='off')return null
  const selected=choices.find(o=>o.i===i)
  if(!selected)return null
  const review=priorityReview(policy,selected.priority,choices.map(o=>o.priority))
  if(selected.agreement)review.agreement=selected.agreement
  return review
}
function staffingAgreement(r,i,a=r.a){
  if(priorityAt(r.d).mode==='off')return null
  return pickupAgreement({pickup:true,employeeId:db.staff[i].id,d:r.d,u:r.u,a,b:r.b})
}
function staffingAgreementIssue(r,a){
  if(r.from!==null)return ''
  const current=staffingAgreement(r,staffIndex(r),a)
  const block=cbaBlock(current)
  if(block)return block
  if(!cbaNeedsManager(current))return ''
  const prior=r.history.findLast(h=>h.state==='Offered')?.priorityDecision
  if(!prior?.overtimeReason||prior.selected.employeeId!==r.employeeId||
    current.version!==prior.agreement?.version||current.daily.added>prior.agreement.daily.added||
    current.weekly.added>prior.agreement.weekly.added)
    return 'CBA overtime changed. A Nurse Manager must review a new offer.'
  return ''
}
