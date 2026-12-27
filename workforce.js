tabs.push('Leave & swaps')
navIcons.push('swap')
for(const i of [0,1,3,4])roles[i][2].splice(3,0,21)

const leaveKinds=['PTO','Leave','Sick leave']
const availabilityKinds=['Unavailable','Preferred']
const workforce=()=>db.workforce||[]
const isLeave=r=>leaveKinds.includes(r.kind)
const workforceManager=()=>role===1
const workforcePending=r=>['Awaiting consent','Pending'].includes(r.state)
const workforceMinutes=n=>n+' min ('+ +(n/60).toFixed(2)+' h)'

function workforceWindow(r,d){
  if(r.d<=d&&d<=r.last)return [d===r.d?r.a:420,d===r.last?r.b:1860]
}
function workforceOverlap(r,d,a,b){
  const window=workforceWindow(r,d)
  return window&&intersects(a,b,...window)
}
function recordedAvailability(id,d,kind){
  const oneOff=workforce().filter(r=>r.owner===id&&r.state==='Approved'&&r.kind===kind)
    .map(r=>workforceWindow(r,d)).filter(Boolean)
  return oneOff.concat(recurringAvailability()
    .filter(r=>r.owner===id&&r.kind===kind&&recurrenceMatches(r,d)).map(r=>[r.a,r.b]))
}
function workforceConflict(id,d,a,b,leaveOnly=false){
  if(workforce().some(r=>isLeave(r)&&r.owner===id&&r.state==='Approved'&&workforceOverlap(r,d,a,b)))
    return 'Approved leave conflicts with this interval.'
  if(!leaveOnly&&calloutConflict(id,d,a,b))return calloutConflict(id,d,a,b)
  if(!leaveOnly&&recordedAvailability(id,d,'Unavailable').some(([start,end])=>intersects(a,b,start,end)))
    return 'Recorded unavailability conflicts with this interval.'
  return ''
}
function preferredMinutes(id,d,a,b){
  let end=a,total=0
  const windows=recordedAvailability(id,d,'Preferred').sort(([a],[b])=>a-b)
  for(const [start,stop] of windows){
    const next=Math.min(stop,b)
    total+=Math.max(0,next-Math.max(end,start))
    end=Math.max(end,next)
  }
  return total
}
function withoutAbsences(rows,d,preview,ignore){
  const windows=new Map()
  function block(id,window){
    if(!windows.has(id))windows.set(id,[])
    windows.get(id).push(window)
  }
  for(const r of preview?workforce().concat(preview):workforce()){
    if(r===ignore||!isLeave(r)||r.state!=='Approved'&&r!==preview)continue
    const window=workforceWindow(r,d)
    if(!window)continue
    block(r.owner,window)
  }
  for(const c of callouts())if(c.d===d)block(c.employeeId,[c.a,c.b])
  if(!windows.size)return rows
  return rows.flatMap(x=>{
    const blocks=windows.get(db.staff[x.i].id)
    if(!blocks)return [x]
    let pieces=[x]
    for(const [a,b] of blocks)pieces=pieces.flatMap(s=>{
      if(!intersects(a,b,s.a,s.b))return [s]
      const kept=[]
      if(s.a<a)kept.push({...s,b:a})
      if(b<s.b)kept.push({...s,a:b})
      return kept
    })
    return pieces
  })
}
function extraVacancies(before,after){
  const points=[...new Set([...before,...after].flatMap(x=>[x.a,x.b]))].sort((a,b)=>a-b)
  const result=[]
  for(let i=0;i<points.length-1;i++){
    const a=points[i],b=points[i+1]
    const n=(after.find(x=>x.a<=a&&a<x.b)?.n||0)-(before.find(x=>x.a<=a&&a<x.b)?.n||0)
    if(n<=0)continue
    const last=result.at(-1)
    if(last?.b===a&&last.n===n)last.b=b
    else result.push({a,b,n})
  }
  return result
}
function leaveVacancies(r){
  const output=[]
  for(let d=r.d;d<=r.last;d=plus(d,1)){
    const day=readDay(d)
    const existing=r.state==='Approved'?r:null
    for(const u of new Set(day.s.concat(breakRows(day)).filter(x=>
      x.u!==8&&(x.i!==undefined?db.staff[x.i].id===r.owner:x.relief===r.owner)&&workforceOverlap(r,d,x.a,x.b)
    ).map(x=>x.u))){
      const before=gaps(u,day.s,day,null,existing)
      const after=gaps(u,day.s,day,existing?null:r)
      for(const g of extraVacancies(before,after))output.push({...g,u,d})
    }
  }
  return output
}
function vacanciesView(rows,backfill=false){
  if(!rows.length)return '<p>No additional projected vacancies.</p>'
  return rows.map(g=>`<div class="row list"><span>${pretty(g.d)} · ${U[g.u]} · ${tm(g.a)}–${tm(g.b)}</span>
    <b>${g.n} RN short · ${(g.b-g.a)*g.n} RN-min</b>
    ${backfill?`<button type=button class="right link" onclick="daily('${g.d}',${g.u})">View schedule</button>`:''}
    ${backfill&&coordinator()?`<button type=button onclick="newJob(${g.u},${g.a},${g.b},'${g.d}')">Request RN</button>`:''}</div>`).join('')
}
function workforceDisposition(r,state,detail){
  if(!workforce().includes(r))(db.workforce??=[]).unshift(r)
  r.state=state
  const entry={state,actor:identity(role),at:new Date().toISOString()}
  if(detail)entry.detail=detail
  r.history.push(entry)
  persist('Workforce request · '+r.id+' · '+state,true)
}
function timeAway(){
  if(role!==4||failed)return
  const d=date<todayKey()?todayKey():date
  modal('Availability or time off',sel('Type','kind',[...leaveKinds,...availabilityKinds].map(k=>opt(k,k,'PTO')).join(''))+
    `<div class=pair><label>First staffing date<input required type=date name=d min="${todayKey()}" value="${d}"></label><label>Last staffing date<input required type=date name=last min="${todayKey()}" value="${d}"></label></div>
    <div class=pair>${time('From','a',420)+time('Until','b',1140)}</div>
    <p>Enter one continuous period. Times before 07:00 belong to the following morning. Preferred hours guide offers. Unavailability applies to new work. Leave requires manager approval.</p>`,v=>{
    const r={id:uuid(),owner:db.staff[selfId].id,kind:v.kind,d:v.d,last:v.last,a:min(v.a),b:timeEnd(v.b),history:[]}
    if(![...leaveKinds,...availabilityKinds].includes(r.kind)||!r.d||!r.last||r.d<todayKey()||r.last<r.d||
      r.last>plus(r.d,41)||!Number.isInteger(r.a)||!Number.isInteger(r.b)||r.d===r.last&&r.a>=r.b)
      return 'Choose a positive interval within 42 staffing dates, starting today or later.'
    if(workforce().some(x=>x.owner===r.owner&&['Pending','Approved'].includes(x.state)&&
      (isLeave(r)?isLeave(x):r.kind===x.kind)&&intersects(stamp(x.d,x.a),stamp(x.last,x.b),stamp(r.d,r.a),stamp(r.last,r.b))))
      return 'A request of this type already overlaps. Review your existing entries.'
    workforceDisposition(r,isLeave(r)?'Pending':'Approved')
  },'Submit')
}
function tradable(day,x){
  const id=db.staff[x.i].id
  return x.u!==8&&!x.caseId&&!x.group&&!x.requestId&&!breakDuty(day,x)&&
    !day.events.some(e=>e.i===x.i)&&!day.care?.[x.u]?.some(p=>p.rn===id&&intersects(x.a,x.b,p.a,p.b))
}
function tradeReview(r,proposedDays){
  if(r.slots[0].owner===r.slots[1].owner)return {error:'Choose a different employee.'}
  const changes=[]
  for(const [index,s] of r.slots.entries()){
    const other=r.slots[1-index],day=proposedDays?.get(s.d)||readDay(s.d)
    const x=day.s.find(y=>y.id===s.segment)
    if(s.d<todayKey()||!x||!tradable(day,x)||db.staff[x.i].id!==s.owner||
      x.a!==s.a||x.b!==s.b||db.units[x.u].id!==s.unitId)return {error:'An assignment changed, is locked or has expired.'}
    const i=db.staff.findIndex(p=>p.id===other.owner)
    const credential=credentialIssue(db.staff[i],x.u,s.d,s.b)
    if(credential)return {error:credential}
    for(const id of [s.owner,other.owner]){
      const conflict=workforceConflict(id,s.d,s.a,s.b)
      if(conflict)return {error:conflict}
    }
    if(day.s.some(y=>!(s.d===other.d&&y.id===other.segment)&&y.i===i&&intersects(y.a,y.b,s.a,s.b))||
      reliefBusy(day,other.owner,s.a,s.b)||pendingOffer(other.owner,s.d,s.a,s.b))return {error:'Conflicting assignment, relief duty or staffing offer.'}
    changes.push({s,day,x,i})
  }
  const drafts=new Map(changes.map(({s,day})=>[s.d,day.s]))
  const work=workAssessment(changes.map(({s,x,i})=>({d:s.d,remove:[x],add:[{...x,i}]})),drafts)
  if(work.blocks.length)return {error:work.blocks.join(' ')}
  const hours=[]
  const weeks=new Set(changes.map(({s})=>weekStartDay(s.d)))
  for(const week of weeks){
    const totals=laborMinutes(week)
    for(const i of changes.map(x=>x.i)){
      const before=totals[i].weekly
      const delta=changes.filter(({s})=>weekStartDay(s.d)===week)
        .reduce((n,{x,i:incoming})=>n+(Number(i===incoming)-Number(i===x.i))*(x.b-x.a),0)
      const after=before+delta
      hours.push({i,week,before,after})
      if(!workPolicy().enabled&&Math.max(0,after-hospitalPolicy('scheduling').swapLimit)>Math.max(0,before-hospitalPolicy('scheduling').swapLimit))
        return {error:'This swap increases projected weekly overtime for '+db.staff[i].n+'.',hours}
    }
  }
  for(const {s,x,day} of changes){
    const roster=day.s.map(y=>{
      const change=changes.find(z=>z.s.d===s.d&&z.x===y)
      return change?{...y,i:change.i}:y
    })
    if(extraVacancies(gaps(x.u,day.s,day),gaps(x.u,roster,day)).length)
      return {error:'The exchange creates an additional projected coverage gap.'}
  }
  return {changes,hours,work}
}
function swapForm(){
  if(role!==4||failed)return
  const d=date,day=D
  const own=day.s.filter(x=>x.i===selfId&&tradable(day,x))
  if(!own.length||d<todayKey())return showBlock('Select a current or future date with an unlocked shift.')
  const label=x=>db.staff[x.i].n+' · '+db.units[x.u].name+' · '+tm(x.a)+'–'+tm(x.b)
  let options=[],targetDay,loaded
  modal('Propose a swap',sel('Your shift · '+pretty(d),'own',own.map((x,k)=>opt(k,label(x),0)).join(''))+
    `<label>Other staffing date<input required type=date name=other min="${todayKey()}" value="${d}"></label>
    <label>Requested shift<select required name=target></select></label><p>Submitting records your consent. The other nurse must accept before manager review.</p>`,v=>{
    const x=own[v.own],y=options[v.target]
    if(!x||!y||v.other!==loaded)return 'Choose two valid assignments.'
    const slots=[x,y].map((s,i)=>({segment:s.id??=uuid(),owner:db.staff[s.i].id,unitId:db.units[s.u].id,d:i?loaded:d,a:s.a,b:s.b}))
    const r={id:uuid(),kind:'Swap',owner:slots[0].owner,slots,history:[]}
    const {error}=tradeReview(r,new Map([[d,day],[loaded,targetDay]]))
    if(error)return error
    db.d[loaded]??=targetDay
    workforceDisposition(r,'Awaiting consent')
  },'Propose swap')
  const form=$('form').elements
  function populate(){
    loaded=form.other.value
    targetDay=loaded?(loaded===d?day:readDay(loaded)):null
    options=targetDay?.s.filter(x=>x.i!==selfId&&tradable(targetDay,x))||[]
    form.target.innerHTML=options.map((x,i)=>opt(i,label(x),0)).join('')
  }
  form.other.onchange=populate
  populate()
}
function workforceAction(id,action){
  if(failed)return showBlock('Reload to review the latest saved roster.')
  const r=workforce().find(x=>x.id===id),me=db.staff[selfId].id
  if(!r)return
  const swap=r.kind==='Swap',participant=me===r.owner||me===r.slots?.[1].owner
  if(role===4&&participant&&action==='Withdraw'&&
    (workforcePending(r)||r.state==='Approved'&&availabilityKinds.includes(r.kind)))return workforceDisposition(r,'Withdrawn')
  if(role===4&&swap&&me===r.slots[1].owner&&r.state==='Awaiting consent'){
    if(action==='Decline')return workforceDisposition(r,'Declined')
    if(action==='Accept'){
      const {error}=tradeReview(r)
      return error?workforceDisposition(r,'Blocked',error):workforceDisposition(r,'Pending')
    }
  }
  if(!workforceManager()||r.state!=='Pending')return
  if(action==='Deny')return workforceDisposition(r,'Denied')
  if(action!=='Approve')return
  if(swap){
    const review=tradeReview(r)
    if(review.error)return workforceDisposition(r,'Blocked',review.error)
    if(review.work.items.length)return modal('Review swap work limits',workFields(review.work),v=>{
      if(failed||r.state!=='Pending')return 'Reload and review the swap.'
      const current=tradeReview(r)
      if(current.error)return workforceDisposition(r,'Blocked',current.error)
      const issue=validateWork(current.work,v.workReason)
      if(issue)return issue
      if(current.work.items.length)r.workApproval=workApproval(current.work,v.workReason)
      commit(current.changes)
    },'Approve exception and swap')
    return commit(review.changes)

    function commit(changes){
      for(const {day,x,i} of changes){omitRotation(day,x);x.i=i;x.id=uuid();delete x.workApproval}
      workforceDisposition(r,'Approved')
    }
  }
  modal('Review leave',`<p>${nurseName(r.owner)} · ${r.kind}</p>${vacanciesView(leaveVacancies(r))}
    <p>Backfill owner · Central Staffing. Approving leave preserves the scheduled shifts and updates projected coverage.</p>`,()=>{
    if(r.state!=='Pending'||failed)return 'This request changed. Reload and review it again.'
    workforceDisposition(r,'Approved')
  },'Confirm leave')
}
function workforceBoard(){
  const me=db.staff[selfId].id
  const rows=workforce().filter(r=>role===1||role===4&&(r.owner===me||r.slots?.[1].owner===me)||
    coordinator()&&(r.kind==='Swap'||isLeave(r)&&r.state==='Approved'))
  return `<section class="planbar pad row"><b>Requests · all dates</b>${role===4?
    '<button class="right primary" onclick="timeAway()">Availability or leave</button><button onclick="swapForm()">Swap a shift</button><button onclick="recurringRules(true)">Recurring availability</button><small>Choose your shift date above.</small>':
    '<small>Nurse Manager approves requests. Central Staffing coordinates backfill.</small>'}</section>
  <section class=next>${rows.map(r=>{
    const swap=r.kind==='Swap',participant=role===4&&(me===r.owner||me===r.slots?.[1].owner)
    const button=t=>`<button onclick="workforceAction('${r.id}','${t}')">${t}</button>`
    const review=swap&&workforcePending(r)?tradeReview(r):null
    const problem=r.state==='Blocked'?r.history.at(-1).detail:review?.error
    return `<div class=list><div class=row><b>${nurseName(r.owner)} · ${isLeave(r)&&coordinator()?'Leave':r.kind}</b><span class="right badge">${r.state}</span></div>
    ${swap?r.slots.map(s=>`<p>${nurseName(s.owner)} · ${U[db.units.findIndex(u=>u.id===s.unitId)]} · ${pretty(s.d)} · ${tm(s.a)}–${tm(s.b)} · ${workforceMinutes(s.b-s.a)}</p>`).join(''):
       `<p>${pretty(r.d)} · ${tm(r.a)} to ${pretty(r.last)} · ${tm(r.b)}</p>`}
    ${review?.hours&&role===1?`<details><summary>Scheduled weekly hours</summary>${review.hours.map(h=>
      `<p>${esc(db.staff[h.i].n)} · Week of ${pretty(h.week)} · ${workforceMinutes(h.before)} → ${workforceMinutes(h.after)}</p>`).join('')}</details>`:''}
    ${workSummary(review?.work)}
    ${r.workApproval?`<p>Work-limit exception · Policy ${r.workApproval.version} · ${esc(r.workApproval.reason)}</p>`:''}
    ${problem?`<p class=danger>${esc(problem)}${r.state==='Blocked'?' No exchange was applied.':''}</p>`:''}
    ${isLeave(r)&&r.state==='Approved'?`<details${coordinator()?' open':''}><summary>Backfill · Central Staffing</summary>${vacanciesView(leaveVacancies(r),role!==4)}</details>`:''}
    <div class=row>${participant&&(workforcePending(r)||r.state==='Approved'&&availabilityKinds.includes(r.kind))?button('Withdraw'):''}
    ${role===4&&me===r.slots?.[1].owner&&r.state==='Awaiting consent'?button('Accept')+button('Decline'):''}
    ${workforceManager()&&r.state==='Pending'?button('Approve')+button('Deny'):''}</div>
    <details><summary>History</summary>${r.history.map(h=>`<p>${h.state} · ${esc(h.actor)} · ${new Date(h.at).toLocaleString()}</p>`).join('')}</details></div>`
  }).join('')||'<p class=pad>No requests yet.</p>'}</section>`
}
