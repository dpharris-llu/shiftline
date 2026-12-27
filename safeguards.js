// Synthetic unit limits and acuity review evidence are optional for each hospital unit.
tabs.push('Staffing safeguards')
navIcons.push('alert')
for(const i of [0,1,2,3,5])roles[i][2].push(25)

const specialties=['Telemetry interpretation','Critical care','Pediatric care']
const staffingPolicy=u=>db.units[u]?.staffingPolicy
const acuityReviews=()=>db.acuityReviews||[]
const canSetSafeguards=()=>[0,1].includes(role)
let safeguardUnit=0

function verifiedReview(day,u,t){
  const unitId=db.units[u].id,d=rosterDate(day),at=absoluteMinute(d,t)
  return acuityReviews().findLast(r=>r.unitId===unitId&&absoluteMinute(r.d,r.a)<=at)
}
function acuityStatus(day,u,t){
  if(!staffingPolicy(u))return null
  const r=verifiedReview(day,u,t)
  if(!r)return {state:'Unverified'}
  const at=absoluteMinute(rosterDate(day),t),expires=absoluteMinute(r.d,r.a)+r.validMinutes
  return {state:at>=expires?'Stale':'Current',review:r,expires}
}
function staffingReviewTicks(day,u){
  if(!staffingPolicy(u))return []
  const start=absoluteMinute(rosterDate(day),0),unitId=db.units[u].id
  return acuityReviews().filter(r=>r.unitId===unitId).flatMap(r=>{
    const a=absoluteMinute(r.d,r.a)-start
    return [a,a+r.validMinutes].filter(t=>420<t&&t<1860)
  })
}
function staffingMinimum(day,u,t,workload,scenario){
  const policy=staffingPolicy(u)
  const floor=californiaStaffingMinimum(day,u,t,scenario)
  if(!policy)return Math.max(workload,floor)
  const cases=day.care?.[u]?casesAt(day,u,t):null
  const census=scenario?.census??cases?.length??day.acu[u][0]
  const dedicated=scenario?.dedicated??cases?.filter(p=>p.dedicated).length??0
  const ratio=policy.ratio?dedicated+Math.ceil((census-dedicated)/policy.ratio):0
  const seats=Object.values(policy.mix).reduce((n,count)=>n+count,0)
  return Math.max(workload,ratio,seats,floor)
}
function protectedStaffingMinimum(day,u,t,workload,scenario){
  const baseline=staffingMinimum(day,u,t,workload,scenario)
  return staffingPolicy(u)?Math.max(baseline,verifiedReview(day,u,t)?.floor??0):baseline
}

// Match each specialty position to a distinct eligible RN. Reassign earlier matches if needed.
function specialtyShortages(u,employeeIds){
  const policy=staffingPolicy(u)
  if(!policy)return []
  const workers=[...new Set(employeeIds)].map(employee).filter(Boolean)
  const available=new Map(specialties.map(skill=>[skill,workers.filter(p=>p.specialties?.includes(skill))]))
  const slots=specialties.flatMap(skill=>Array(policy.mix[skill]??0).fill(skill))
    .sort((a,b)=>available.get(a).length-available.get(b).length)
  const assignment=new Map()
  const unfilled=new Map()
  function match(slot,visited){
    for(const p of available.get(slots[slot])){
      if(visited.has(p.id))continue
      visited.add(p.id)
      if(!assignment.has(p.id)||match(assignment.get(p.id),visited)){
        assignment.set(p.id,slot)
        return true
      }
    }
    return false
  }
  slots.forEach((skill,slot)=>{
    if(!match(slot,new Set()))unfilled.set(skill,(unfilled.get(skill)??0)+1)
  })
  return [...unfilled].map(([skill,n])=>({skill,n}))
}
function specialtyWindows(u,ticks,idsAt){
  const output=[]
  if(!staffingPolicy(u))return output
  const last=new Map()
  for(let i=0;i<ticks.length-1;i++){
    const a=ticks[i],b=ticks[i+1]
    for(const {skill,n} of specialtyShortages(u,idsAt(a))){
      const before=last.get(skill)
      if(before?.b===a&&before.n===n)before.b=b
      else{
        const gap={u,skill,n,a,b}
        output.push(gap)
        last.set(skill,gap)
      }
    }
  }
  return output
}
function plannedSpecialtyGaps(day,u,from=420,until=1860,roster){
  if(!staffingPolicy(u)||from>=until)return []
  const shifts=(roster??coverageRoster(day)).filter(x=>x.u===u&&intersects(x.a,x.b,from,until))
  const times=[...new Set([from,until,...shifts.flatMap(x=>[Math.max(from,x.a),Math.min(until,x.b)])])].sort((a,b)=>a-b)
  return specialtyWindows(u,times,t=>shifts.filter(x=>x.a<=t&&t<x.b).map(x=>db.staff[x.i].id))
}
function sourceSafeguardIssue(day,u,from,until,proposal){
  if(!staffingPolicy(u))return ''
  const ticks=[from,...staffingReviewTicks(day,u).filter(t=>from<t&&t<until)]
  if(ticks.some(t=>acuityStatus(day,u,t).state==='Unverified'))
    return 'Sending unit has no verified acuity baseline for this interval.'
  const before=plannedSpecialtyGaps(day,u,from,until)
  const after=plannedSpecialtyGaps(day,u,from,until,coverageRoster(day,proposal))
  if(specialties.some(skill=>extraVacancies(before.filter(g=>g.skill===skill),after.filter(g=>g.skill===skill)).length))
    return 'Sending unit would lose a required specialty.'
  return ''
}
function formattedAcuityTime(minute){
  return new Date(minute*60000).toISOString().slice(0,16).replace('T',' · ')
}
function acuityNotice(day,u,t,link=true){
  const health=acuityStatus(day,u,t)
  if(!health)return ''
  const {state,review,expires}=health
  const details=review?`Last verified floor · ${review.floor} RNs · ${formattedAcuityTime(absoluteMinute(review.d,review.a))} ·
    Review due ${formattedAcuityTime(expires)}`:'No verified staffing floor recorded'
  return `<p class="${state==='Current'?'':'shortage'}"><b>Acuity ${state.toLowerCase()}</b> · ${details}
    ${state==='Current'?'':' · Charge Nurse review needed'}
    ${link&&state!=='Current'?`<button class=link onclick="openSafeguards(${u})">Review acuity</button>`:''}</p>`
}
function specialtyGapRows(rows,d=date,request=true){
  return rows.map(x=>`<div class="row list"><b>${x.skill} · ${x.n} RN short</b><span>${tm(x.a)}–${tm(x.b)}</span>
    ${request&&(lead()||coordinator())?`<button class="right link" onclick="newJob(${x.u},${x.a},${x.b},'${d}','${x.skill}')">Request specialty RN</button>
    <button class=link onclick="trackIncident('Projected specialty shortage',${x.u},${x.a},${x.b},'${x.skill}')">Track projected specialty gap</button>`:''}</div>`).join('')
}

function openSafeguards(u){
  if(role===4)return
  safeguardUnit=u;go(25)
}
function editStaffingPolicy(u){
  if(!canSetSafeguards()||failed)return
  const unit=db.units[u],p=staffingPolicy(u)
  modal('Synthetic unit staffing policy',`<p>${U[u]}</p>
    <label>Maximum shared patients per RN (0 uses workload only)<input name=ratio type=number required min=0 max=100 value="${p?.ratio??4}"></label>
    <label>Acuity review interval in minutes<input name=reviewMinutes type=number required min=1 max=1440 value="${p?.reviewMinutes??240}"></label>
    <p>Specialty positions count toward total RN demand. Each position requires a distinct qualified RN.</p>
    ${specialties.map((skill,i)=>`<label>${skill} positions<input name="skill${i}" type=number required min=0 max=25 value="${p?.mix[skill]??0}"></label>`).join('')}`,v=>{
    if(failed||db.units[u]!==unit)return 'The unit changed. Open policy settings again.'
    const ratio=+v.ratio,reviewMinutes=+v.reviewMinutes,counts=specialties.map((_,i)=>+v['skill'+i])
    if(!Number.isInteger(ratio)||ratio<0||ratio>100||!Number.isInteger(reviewMinutes)||reviewMinutes<1||reviewMinutes>1440||
      counts.some(n=>!Number.isInteger(n)||n<0||n>25))return 'Enter valid whole numbers for each rule.'
    unit.staffingPolicy={ratio,reviewMinutes,mix:Object.fromEntries(specialties.map((skill,i)=>[skill,counts[i]]))}
    persist('Staffing policy · '+unit.name,true)
  },'Save unit policy')
}
function editSpecialties(i){
  if(!canSetSafeguards()||failed)return
  const p=db.staff[i]
  if(!p)return
  modal('RN specialties',`<p>${esc(p.n)} · ${p.id}</p>
    ${specialties.map((skill,j)=>`<label><input type=checkbox name="skill${j}" ${p.specialties?.includes(skill)?'checked':''}> ${skill}</label>`).join('')}`,v=>{
    if(failed||db.staff[i]!==p)return 'The employee changed. Review their record again.'
    p.specialties=specialties.filter((_,j)=>v['skill'+j])
    persist('Specialty competencies · '+p.id,true)
  },'Save specialties')
}
function recordAcuityReview(u){
  if(!mayPlan()||failed||!staffingPolicy(u))return
  const d=date,day=D,t=atMinute,policy=staffingPolicy(u),unit=db.units[u]
  const floor=staffingMinimum(day,u,t,rawRequired(u,t,day))
  modal('Verify acuity staffing floor',`<p>${U[u]} · ${pretty(d)} · ${tm(t)}</p>
    <p>Record ${floor} RNs from the current synthetic census, workload and unit policy.</p>
    <label>Review reason <input name=reason required maxlength=150 placeholder="Synthetic review notes"></label>`,v=>{
    if(failed||D!==day||date!==d||atMinute!==t||db.units[u]!==unit||staffingPolicy(u)!==policy||
      floor!==staffingMinimum(day,u,t,rawRequired(u,t,day)))return 'Demand or the unit changed. Open a new review.'
    const a=absoluteMinute(d,t)
    if(acuityReviews().some(r=>r.unitId===unit.id&&absoluteMinute(r.d,r.a)>a))return 'A later review already exists for this unit.'
    const reason=v.reason.trim()
    if(!reason||reason.length>150)return 'Enter a synthetic review reason.'
    db.acuityReviews??=[]
    db.acuityReviews.push({id:uuid(),unitId:unit.id,d,a:t,floor,reason,validMinutes:policy.reviewMinutes,at:new Date().toISOString(),actor:identity(role)})
    persist('Acuity floor verified · '+unit.name+' · '+floor+' RN',true)
  },'Verify acuity')
}
function safeguardsBoard(){
  if(role===4)return ''
  const u=safeguardUnit,p=staffingPolicy(u),health=acuityStatus(D,u,atMinute)
  const history=acuityReviews().filter(r=>r.unitId===db.units[u].id).slice().reverse()
  const gaps=plannedSpecialtyGaps(D,u,atMinute,1860)
  return `<section class="planbar row pad"><label>Safeguard unit <select aria-label="Safeguard unit" onchange="safeguardUnit=+this.value;render()">${units(u)}</select></label>
    ${timeControls()}${canSetSafeguards()?'<button class=right onclick="editStaffingPolicy(safeguardUnit)">Configure unit policy</button><button onclick="editCaliforniaUnitType(safeguardUnit)">Map California unit type</button>':''}</section>
    <section class="pad next"><h2>${U[u]} staffing safeguards</h2>
    ${p?`<p>${p.ratio?'Maximum '+p.ratio+' shared patients per RN':'Workload-based RN limit'} · ${p.reviewMinutes} min acuity review interval</p>
      <p>${Object.entries(p.mix).filter(([,n])=>n).map(([skill,n])=>skill+' · '+n).join(' / ')||'No distinct specialty positions required'}</p>
      <p>Staffing requirement now · <b>${required(u,atMinute)} RNs</b></p>${acuityNotice(D,u,atMinute,false)}`:'<p>No synthetic staffing policy configured for this unit.</p>'}
    ${californiaCoverageNotice(D,u,atMinute,californiaProjectedCount(coverageRoster(D),u,atMinute),'projected')||
      '<p>California staffing classification is unmapped.</p>'}
    ${p&&mayPlan()?'<button class=primary onclick="recordAcuityReview(safeguardUnit)">Verify current acuity</button>':''}
    ${health&&health.state!=='Current'&&canTrackIncident()?`<button onclick="trackIncident('Acuity review',${u})">Track acuity review</button>`:''}</section>
    ${p?`<section class="pad next"><h2>Projected specialty gaps</h2>${specialtyGapRows(gaps)||'<p>No projected specialty gaps in this window.</p>'}</section>`:''}
    ${health?`<section class="pad next"><h2>Acuity review history</h2>${history.map(r=>
      `<div class=list><b>${pretty(r.d)} · ${tm(r.a)} · ${r.floor} RN floor</b><p>${esc(r.reason)} · ${esc(r.actor)}</p></div>`).join('')||'<p>No reviews recorded.</p>'}</section>`:''}`
}

function safeguardAlerts(){
  if(![0,1,2,3].includes(role))return ''
  const issues=db.units.flatMap((unit,u)=>{
    const health=acuityStatus(D,u,atMinute)
    return health&&health.state!=='Current'?[{u,state:health.state}]:[]
  })
  return issues.length?`<section class="pad next"><b>Charge Nurse review needed</b>
    <div class=row>${issues.map(({u,state})=>`<button class=link onclick="openSafeguards(${u})">${U[u]} · ${state.toLowerCase()}</button>`).join('')}</div></section>`:''
}
