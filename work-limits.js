// The demonstration applies one revisioned policy per hospital and uses 07:00 staffing dates.
const exampleWorkPolicy={enabled:false,version:0,rest:600,continuous:960,consecutive:7,daily:480,weekly:2400}
const workPolicy=()=>db.workPolicy??exampleWorkPolicy
const canApproveWork=()=>role===1
const canSeeWorkCost=()=>[0,1,3,5].includes(role)
const workHours=n=>+(n/60).toFixed(2)+' h'
const absoluteMinute=(d,n)=>Date.parse(d)/60000+n
const finishedDuty=type=>type==='Clock out'
const workingPunch=type=>['Clock in','Transfer','End meal'].includes(type)

function mergeDuty(rows){
  const merged=[]
  for(const row of [...rows].sort((a,b)=>a.a-b.a)){
    const prior=merged.at(-1)
    if(prior&&row.a<=prior.b)prior.b=Math.max(prior.b,row.b)
    else merged.push({a:row.a,b:row.b})
  }
  return merged
}
function punchDuty(day,i){
  const punches=day.events.filter(p=>p.i===i).sort((a,b)=>a.t-b.t)
  const sessions=[]
  let session,previous
  for(const punch of punches){
    if(punch.type==='Clock in'){
      session={a:punch.t,b:punch.t,closed:false,worked:[]}
      sessions.push(session)
    }else if(session){
      if(workingPunch(previous.type)&&punch.t>previous.t)session.worked.push({a:previous.t,b:punch.t})
      session.b=punch.t
      if(finishedDuty(punch.type)){session.closed=true;session=null}
    }
    previous=punch
  }
  return sessions.filter(s=>s.a<s.b)
}
function subtractDuty(rows,blocks){
  let remaining=rows
  for(const {a,b} of blocks)remaining=remaining.flatMap(x=>{
    if(!intersects(a,b,x.a,x.b))return [x]
    const parts=[]
    if(x.a<a)parts.push({a:x.a,b:a})
    if(x.b>b)parts.push({a:b,b:x.b})
    return parts
  })
  return remaining
}
function combinedDuty(day,roster,i){
  const relief=breakRows(day).filter(b=>b.relief===db.staff[i].id&&occupied(b)&&!coverageError(b,day))
    .map(b=>({a:b.a,b:breakEnd(b)}))
  const available=withoutAbsences(roster.filter(x=>x.i===i).concat(relief.map(x=>({...x,i}))),rosterDate(day))
  const planned=mergeDuty(available)
  const actual=punchDuty(day,i)
  // A closed session replaces intersecting assignments. An open session preserves future planned minutes.
  const replacements=actual.map(s=>{
    const matching=s.closed?available.filter(p=>intersects(s.a,s.b,p.a,p.b)):[]
    return {a:Math.min(s.a,...matching.map(p=>p.a)),b:Math.max(s.b,...matching.map(p=>p.b))}
  })
  const projected=subtractDuty(planned,replacements)
  return {
    actual,
    duty:mergeDuty(projected.concat(actual)),
    minutes:mergeDuty(projected.concat(actual.flatMap(x=>x.worked))).reduce((n,x)=>n+x.b-x.a,0)
  }
}
function restGaps(tours){
  return tours.slice(1).map((tour,k)=>({a:tours[k].b,b:tour.a,left:tours[k],right:tour}))
}
function workAssessment(edits,drafts=new Map()){
  const policy=workPolicy(),result={blocks:[],items:[],cost:0,version:policy.version}
  if(!policy.enabled||!edits.length)return result
  const proposed=new Map()
  const days=new Map()
  const load=d=>{
    if(!days.has(d))days.set(d,readDay(d))
    return days.get(d)
  }
  for(const {d,remove=[],add=[]} of edits){
    const rows=proposed.get(d)??drafts.get(d)??load(d).s
    proposed.set(d,rows.filter(x=>!remove.includes(x)).concat(add))
  }
  const changedDates=[...proposed.keys()].sort()
  const margin=Math.max(7,policy.consecutive)
  const first=plus(changedDates[0],-margin),last=plus(changedDates.at(-1),margin)
  for(const i of new Set(edits.flatMap(e=>[...(e.remove??[]),...(e.add??[])].map(x=>x.i)))){
    const worker=db.staff[i],label=worker.n
    const beforeTours=[],afterTours=[],beforeDays=new Map(),afterDays=new Map(),weeks=new Map()
    for(let d=first;d<=last;d=plus(d,1)){
      const day=load(d),before=drafts.get(d)??day.s,after=proposed.get(d)??before
      const prior=combinedDuty(day,before,i),next=before===after?prior:combinedDuty(day,after,i)
      const absolute=x=>({a:absoluteMinute(d,x.a),b:absoluteMinute(d,x.b)})
      beforeTours.push(...prior.duty.map(absolute));afterTours.push(...next.duty.map(absolute))
      beforeDays.set(d,prior.duty.length>0);afterDays.set(d,next.duty.length>0)
      const week=weekStartDay(d)
      const totals=weeks.get(week)??{before:0,after:0}
      totals.before+=prior.minutes;totals.after+=next.minutes;weeks.set(week,totals)

      if(!proposed.has(d))continue
      const added=edits.filter(e=>e.d===d).flatMap(e=>e.add??[]).filter(x=>x.i===i)
      const retained=after.filter(x=>x.i===i&&!added.includes(x))
      for(const [k,x] of added.entries()){
        const conflict=retained.concat(added.slice(0,k)).find(y=>intersects(x.a,x.b,y.a,y.b))
        const oldDuty=before.filter(y=>y.i===i&&y.u===x.u&&y.a<=x.a&&y.b>=x.b)
        if(conflict)result.blocks.push(label+' · Overlap with '+(db.units[conflict.u]?.name??'Transit')+' '+tm(conflict.a)+'–'+tm(conflict.b)+'.')
        if(!oldDuty.length&&prior.actual.some(s=>intersects(x.a,x.b,s.a,s.b)))
          result.blocks.push(label+' · Proposed work overlaps recorded duty.')
      }
      addApproval(result,worker.id,d,'day',prior.minutes,next.minutes,policy.daily)
    }

    for(const [week,{before,after}] of weeks){
      if(before===after)continue
      addApproval(result,worker.id,week,'week',before,after,policy.weekly)
      const cost=m=>rateFor(worker.kind)*(m+payrollPremium()*Math.max(0,m-payrollThreshold()))/60
      result.cost+=cost(after)-cost(before)
    }
    const prior=mergeDuty(beforeTours),next=mergeDuty(afterTours)
    const addedDuty=subtractDuty(next,prior)
    const addedTo=t=>addedDuty.some(x=>intersects(x.a,x.b,t.a,t.b))
    if(!addedDuty.length)continue
    // Review short rests introduced by the proposal.
    const oldGaps=new Set(restGaps(prior).map(g=>g.a+':'+g.b))
    for(const gap of restGaps(next)){
      if(gap.b-gap.a<policy.rest&&!oldGaps.has(gap.a+':'+gap.b)&&(addedTo(gap.left)||addedTo(gap.right)))
        result.blocks.push(label+' · '+(gap.b-gap.a)+' min rest. Minimum '+policy.rest+' min.')
    }
    for(const tour of next){
      if(addedTo(tour)&&tour.b-tour.a>policy.continuous)
        result.blocks.push(label+' · '+workHours(tour.b-tour.a)+' continuous duty. Maximum '+workHours(policy.continuous)+'.')
    }
    for(const d of changedDates){
      if(beforeDays.get(d)||!afterDays.get(d))continue
      let streak=1
      for(const direction of [-1,1]){
        for(let neighbour=plus(d,direction);afterDays.get(neighbour);neighbour=plus(neighbour,direction))streak++
      }
      if(streak>policy.consecutive)result.blocks.push(label+' · More than '+policy.consecutive+' consecutive staffing dates.')
    }
  }
  result.blocks=[...new Set(result.blocks)]
  return result
}
function addApproval(result,employeeId,d,period,before,after,limit){
  const minutes=Math.max(0,after-limit)-Math.max(0,before-limit)
  if(minutes>0)result.items.push({employeeId,d,period,before,after,limit,minutes})
}
function assessShift(d,x,old){
  return workAssessment([{d,remove:old?[old]:[],add:[x]}])
}
function workSummary(review){
  if(!review||!review.blocks.length&&!review.items.length)return ''
  return `${review.blocks.map(x=>`<p class=danger>${esc(x)}</p>`).join('')}
    ${review.items.map(x=>`<p><b>${x.minutes} min require manager approval</b> · ${nurseName(x.employeeId)} · ${x.period==='week'?'Week of ':''}${pretty(x.d)} · ${workHours(x.before)} → ${workHours(x.after)} · ${workHours(x.limit)} threshold</p>`).join('')}
    ${review.items.length&&canSeeWorkCost()?`<p>Estimated change in weekly labor cost · ${usd(review.cost)}. The model uses a weekly premium above ${payHours(payrollThreshold())} hours.</p>`:''}`
}
function workReason(){
  return '<label>Work-limit exception reason<input name=workReason maxlength=150 placeholder="Synthetic reason" required></label>'
}
function validateWork(review,reason,existing){
  if(review.blocks.length)return review.blocks.join(' ')
  if(!review.items.length||approvalMatches(review,existing))return ''
  if(!canApproveWork())return 'A Nurse Manager must review the additional work before it can be assigned.'
  if(!reason?.trim()||reason.trim().length>150)return 'Enter a reason of 1–150 characters to approve the work-limit exception.'
  return ''
}
function approvalMatches(review,approval){
  return approval?.version===review.version&&review.items.every(x=>approval.items.some(y=>
    x.employeeId===y.employeeId&&x.d===y.d&&x.period===y.period&&x.limit===y.limit&&x.before===y.before&&x.after<=y.after
  ))
}
function workApproval(review,reason){
  return {version:review.version,items:review.items,actor:identity(role),at:new Date().toISOString(),reason:reason.trim(),estimatedCost:Math.round(review.cost*100)/100}
}
function workFields(review){
  return workSummary(review)+(review.items.length&&!review.blocks.length&&canApproveWork()?workReason():'')
}

function editWorkPolicy(){
  if(!canApproveWork()||failed)return
  const p=workPolicy()
  const input=(name,label,min,max)=>`<label>${label}<input name="${name}" type=number min="${min}" max="${max}" step=1 value="${p[name]}" required></label>`
  modal('Demo work limits',`<label><input type=checkbox name=enabled ${p.enabled?'checked':''}> Apply this policy to new roster changes</label>
    <div class=pair>${input('rest','Minimum rest (min)',0,1440)}${input('continuous','Maximum continuous duty (min)',1,2880)}</div>
    <div class=pair>${input('daily','Daily approval after (min)',0,1440)}${input('weekly','Weekly approval after (min)',0,10080)}</div>
    ${input('consecutive','Maximum consecutive staffing dates',1,31)}
    <p>Applies across units at this hospital. Workdays begin at 07:00 and weeks begin ${policyWeekdays[hospitalPolicy('scheduling').weekStart]}.</p>`,v=>{
    const limits={rest:1440,continuous:2880,daily:1440,weekly:10080,consecutive:31}
    const values=Object.fromEntries(Object.keys(limits).map(key=>[key,Number(v[key])]))
    if(Object.entries(values).some(([key,n])=>!v[key]||!Number.isInteger(n)||n<(['continuous','consecutive'].includes(key)?1:0)||n>limits[key]))
      return 'Enter whole minutes and a valid number of staffing dates.'
    db.workPolicy={...values,enabled:Boolean(v.enabled),version:p.version+1}
    persist('Work limits · Policy '+db.workPolicy.version+(db.workPolicy.enabled?' enabled':' paused'),true)
  },'Save policy')
}

function dutyOverruns(d){
  const day=readDay(d),p=workPolicy()
  if(!p.enabled)return []
  return db.staff.flatMap((worker,i)=>{
    const planned=mergeDuty(day.s.filter(x=>x.i===i))
    return punchDuty(day,i).filter(s=>s.closed).flatMap(s=>{
      const matched=planned.filter(x=>intersects(s.a,s.b,x.a,x.b)).at(-1)
      if(!matched||s.b<=matched.b)return []
      const next=day.s.concat(readDay(plus(d,1)).s.map(x=>({...x,a:x.a+1440,b:x.b+1440})))
        .filter(x=>x.i===i&&x.a>=matched.b).sort((a,b)=>a.a-b.a)[0]
      if(!next||next.a-s.b>=p.rest)return []
      return [`<p>${esc(worker.n)} · Clocked out ${tm(s.b)} · Next ${U[next.u]} assignment ${pretty(plus(d,Math.floor(next.a/1440)))} · ${wall(next.a)} · ${next.a<s.b?'Overlapping commitment':(next.a-s.b)+' min rest'} · Review with staffing</p>`]
    })
  })
}
function workPolicyPanel(d){
  const p=workPolicy(),overruns=dutyOverruns(d)
  return `<section class="pad next"><div class=row><h2>Work limits</h2>
    ${canApproveWork()?'<button class=right onclick="editWorkPolicy()">Configure work limits</button>':''}</div>
    <p>${p.enabled?'Policy '+p.version+' · '+p.rest+' min rest · '+workHours(p.continuous)+' continuous duty · '+p.consecutive+' consecutive staffing dates':'Demo policy paused'}</p>
    ${p.enabled?`<p>Manager approval for additional time over ${workHours(p.daily)} per staffing date or ${workHours(p.weekly)} per staffing week.</p>`:''}
    ${overruns.length?`<h3>Clock-out conflicts · ${pretty(d)}</h3>${overruns.join('')}`:''}</section>`
}
function overrunNotice(){
  if(![0,1,2,3].includes(role))return ''
  const items=dutyOverruns(date)
  return items.length?`<section class="pad next"><h2>Clock-out conflicts</h2>${items.join('')}</section>`:''
}
