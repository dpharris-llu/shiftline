tabs.push('Leave & swaps')
navIcons.push('swap')
for(const i of [0,1,3,4])roles[i][2].splice(1,0,21)
const workforce=()=>db.workforce||[]
const canDecide=()=>role===1
const absence=r=>['PTO','Leave','Sick leave'].includes(r.kind)
const touches=(r,id,d,a,b)=>r.owner===id&&r.d<=d&&d<=r.last&&intersects(a,b,d===r.d?r.a:420,d===r.last?r.b:1860)
function unavailable(id,d,a,b){
  return workforce().some(r=>r.state==='Approved'&&(absence(r)||r.kind==='Unavailable')&&touches(r,id,d,a,b))
}
function availableSegments(rows,d,extra){
  const blocks=workforce().filter(r=>absence(r)&&r.state==='Approved'&&r.d<=d&&d<=r.last)
  if(extra)blocks.push(extra)
  for(const r of blocks){
    const a=d===r.d?r.a:420,b=d===r.last?r.b:1860
    rows=rows.flatMap(x=>{
      if(db.staff[x.i].id!==r.owner||!intersects(x.a,x.b,a,b))return [x]
      const parts=[]
      if(x.a<a)parts.push({...x,b:a})
      if(x.b>b)parts.push({...x,a:b})
      return parts
    })
  }
  return rows
}
function disposition(r,state){
  if(!workforce().includes(r))(db.workforce??=[]).unshift(r)
  r.state=state
  r.history.push({state,actor:identity(role),at:new Date().toISOString()})
  persist('Workforce request · '+r.id+' · '+state)
}
function timeAway(){
  if(role!==4)return
  const d=date<todayKey()?todayKey():date
  modal('Availability or time off',sel('Type','kind',['PTO','Leave','Sick leave','Unavailable','Preferred'].map(k=>opt(k,k,'PTO')).join(''))+
    `<div class=pair><label>First staffing date<input required type=date name=d value="${d}"></label><label>Last staffing date<input required type=date name=last value="${d}"></label></div>
    <div class=pair>${time('From','a',420)+time('Until','b',1140)}</div>
    <p>One continuous period. Each staffing date runs 07:00 through 07:00 next morning. Earlier times belong to the next morning. Preferences guide offers. Unavailability blocks new work only. Leave needs manager approval.</p>`,v=>{
    const r={id:uuid(),owner:db.staff[selfId].id,kind:v.kind,d:v.d,last:v.last,a:min(v.a),b:timeEnd(v.b),history:[]}
    if(r.d.length!==10||r.last.length!==10||r.d<todayKey()||r.last<r.d||r.last>plus(r.d,41)||r.d===r.last&&r.a>=r.b)return 'Choose a positive interval within 42 staffing dates, starting today or later.'
    if(workforce().some(x=>x.owner===r.owner&&x.kind!=='Swap'&&['Pending','Approved'].includes(x.state)&&absence(x)===absence(r)&&stamp(x.d,x.a)<stamp(r.last,r.b)&&stamp(r.d,r.a)<stamp(x.last,x.b)))return 'A similar request overlaps. Review your existing entries.'
    disposition(r,absence(r)?'Pending':'Approved')
  },'Submit')
}
function leaveImpact(r){
  const impacts=[]
  for(let d=r.d;d<=r.last;d=plus(d,1)){
    const day=readDay(d),roster=coverageRoster(day)
    for(const u of new Set(roster.filter(x=>x.u!==8&&touches(r,db.staff[x.i].id,d,x.a,x.b)).map(x=>x.u))){
      const lost=amount(gaps(u,availableSegments(day.s,d,r),day))-amount(gaps(u,day.s,day))
      impacts.push(pretty(d)+' · '+U[u]+' · '+Math.max(0,lost)+' additional RN-min short')
    }
  }
  return impacts.join('<br>')||'No scheduled coverage affected.'
}
function tradable(day,x){
  const id=db.staff[x.i].id
  return x.u!==8&&!x.caseId&&!x.group&&!breakDuty(day,x)&&!day.events.some(e=>e.i===x.i)&&
    !day.care?.[x.u]?.some(p=>p.rn===id&&intersects(x.a,x.b,p.a,p.b))
}
function tradeProblem(r){
  const [one,two]=r.slots
  if(one.owner===two.owner)return 'Choose a different employee.'
  for(const s of r.slots){
    const other=s===one?two:one,day=db.d[s.d],x=day?.s.find(y=>y.id===s.segment)
    if(s.d<todayKey()||!x||!tradable(day,x)||db.staff[x.i].id!==s.owner||x.a!==s.a||x.b!==s.b||db.units[x.u].id!==s.unitId)return 'Assignment changed, locked or expired.'
    const i=db.staff.findIndex(p=>p.id===other.owner)
    const issue=credentialIssue(db.staff[i],x.u,s.d,s.b)
    if(issue)return issue
    if([s.owner,other.owner].some(id=>unavailable(id,s.d,s.a,s.b)))return 'Leave or unavailability conflicts with this swap.'
    if(day.s.some(y=>y.id!==other.segment&&y.i===i&&intersects(y.a,y.b,s.a,s.b))||reliefBusy(day,other.owner,s.a,s.b)||jobs().some(j=>!closed(j)&&j.employeeId===other.owner&&j.d===s.d&&intersects(j.a-j.travel,j.b+j.travel,s.a,s.b)))return 'Conflicting work or offer.'
  }
  return ''
}
function swapForm(){
  if(role!==4)return
  const own=D.s.filter(x=>x.i===selfId&&tradable(D,x))
  if(!own.length||date<todayKey())return showBlock('Select a current or future date with an unlocked shift.')
  const label=x=>db.staff[x.i].n+' · '+U[x.u]+' · '+tm(x.a)+'–'+tm(x.b)
  modal('Propose a swap',sel('Your shift · '+pretty(date),'own',own.map((x,k)=>opt(k,label(x),0)).join(''))+
    `<label>Other staffing date<input required type=date name=other value="${date}"></label>
    <label>Requested shift<select required name=target></select></label><p>Submitting gives your consent. The other nurse must accept before manager review. Only unlocked assignments are listed.</p>`,v=>{
    const d=v.other
    if(d!==loaded||!options[v.target])return 'Choose a valid assignment.'
    const x=own[v.own],y=options[v.target]
    const slots=[x,y].map((s,i)=>({segment:s.id??=uuid(),owner:db.staff[s.i].id,unitId:db.units[s.u].id,d:i?d:date,a:s.a,b:s.b}))
    const r={id:uuid(),kind:'Swap',owner:slots[0].owner,slots,history:[]}
    const existing=db.d[d]
    db.d[d]=targetDay
    const problem=tradeProblem(r)
    if(problem){if(!existing)delete db.d[d];return problem}
    disposition(r,'Awaiting consent')
  },'Propose swap')
  let options,targetDay,loaded
  const form=$('form').elements
  function populate(){
    loaded=form.other.value
    if(!loaded)return
    targetDay=readDay(loaded)
    options=targetDay.s.filter(x=>x.i!==selfId&&tradable(targetDay,x))
    form.target.innerHTML=options.map((x,i)=>opt(i,label(x),0)).join('')
  }
  form.other.onchange=populate
  populate()
}
function workforceAction(id,action){
  const r=workforce().find(x=>x.id===id),me=db.staff[selfId].id
  if(!r)return
  const swap=r.kind==='Swap'
  if(role===4&&me===r.owner&&action==='Withdraw'&&(['Pending','Awaiting consent'].includes(r.state)||r.state==='Approved'&&!absence(r)&&!swap))return disposition(r,'Withdrawn')
  if(role===4&&swap&&me===r.slots[1].owner&&r.state==='Awaiting consent'){
    if(action==='Decline')return disposition(r,'Declined')
    if(action==='Accept')return disposition(r,tradeProblem(r)?'Blocked':'Pending')
  }
  if(!canDecide()||r.state!=='Pending')return
  if(action==='Deny')return disposition(r,'Denied')
  if(action!=='Approve')return
  if(swap){
    const problem=tradeProblem(r)
    if(problem){disposition(r,'Blocked');return showBlock(problem+' Both assignments retained.')}
    const changes=r.slots.map((s,i)=>[db.d[s.d].s.find(x=>x.id===s.segment),db.staff.findIndex(p=>p.id===r.slots[1-i].owner)])
    for(const [x,i] of changes){x.i=i;x.id=uuid()}
    return disposition(r,'Approved')
  }
  modal('Review leave',`<p>${nurseName(r.owner)} · ${r.kind}</p><p>${leaveImpact(r)}</p><p>Backfill owner · Central Staffing. Original shifts remain on the roster. Leave reduces projected coverage.</p>`,()=>{disposition(r,'Approved')},'Confirm leave')
}
function workforceBoard(){
  const me=db.staff[selfId].id
  const rows=workforce().filter(r=>role!==4||r.owner===me||r.slots?.[1].owner===me)
  return `<section class="planbar pad row"><b>Requests · all dates</b>${role===4?`<button class="right primary" onclick="timeAway()">Availability or leave</button><button onclick="swapForm()">Swap a shift</button><small>Choose your shift date above.</small>`:'<small>Nurse Manager approves requests. Central Staffing coordinates backfill.</small>'}</section>
  <section class=next>${rows.map(r=>{
    const swap=r.kind==='Swap',mine=role===4&&me===r.owner
    const btn=t=>`<button onclick="workforceAction('${r.id}','${t}')">${t}</button>`
    const problem=swap&&['Awaiting consent','Pending','Blocked'].includes(r.state)?tradeProblem(r):''
    return `<div class=list><div class=row><b>${nurseName(r.owner)} · ${absence(r)&&![1,4].includes(role)?'Leave':r.kind}</b><span class="right badge">${r.state}</span></div>
    ${swap?r.slots.map(s=>`<p>${nurseName(s.owner)} · ${U[db.units.findIndex(u=>u.id===s.unitId)]} · ${pretty(s.d)} · ${tm(s.a)}–${tm(s.b)} · ${(s.b-s.a)/60} h</p>`).join(''):`<p>${pretty(r.d)} · ${tm(r.a)} to ${pretty(r.last)} · ${tm(r.b)}</p>`}
    ${problem?`<p class=danger>${problem}</p>`:''}
    <div class=row>${mine&&(['Pending','Awaiting consent'].includes(r.state)||r.state==='Approved'&&!absence(r)&&!swap)?btn('Withdraw'):''}
    ${role===4&&!mine&&r.state==='Awaiting consent'?btn('Accept')+btn('Decline'):''}
    ${canDecide()&&r.state==='Pending'?btn('Approve')+btn('Deny'):''}</div>
    <details><summary>History</summary>${r.history.map(h=>`<p>${h.state} · ${esc(h.actor)} · ${new Date(h.at).toLocaleString()}</p>`).join('')}</details></div>`
  }).join('')||'<p class=pad>No requests yet.</p>'}</section>`
}
