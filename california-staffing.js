// California general acute care hospital ratios, 22 CCR § 70217(a).
// Pure unit categories use the current caps. Mixed services require additional evidence.
const californiaStaffingSource='https://www.law.cornell.edu/regulations/california/Cal-Code-Regs-Tit-22-SS-70217'
const californiaUnitRules={
  critical:{label:'Critical care (including burn)',cap:2,section:1},
  nicu:{label:'Intensive care newborn nursery',cap:2,rnOnly:true,section:1},
  operating:{label:'Hospital operating room',section:2,
    review:'Verify a circulating RN and a qualified scrub assistant for each patient-occupied room.'},
  labor:{label:'Active labor only',cap:2,section:3},
  antepartum:{label:'Antepartum, no active labor',cap:4,section:3},
  couplets:{label:'Postpartum mother–baby couplets',section:4,
    review:'Verify at most four couplets and at most eight mothers plus infants per licensed nurse.'},
  postpartum:{label:'Postpartum mothers only',cap:6,section:4},
  perinatal:{label:'Combined labor, delivery and postpartum',section:5,
    review:'Verify each assignment. The specified mixed assignment is at most one active labor patient plus a postpartum mother and infant. Single-category assignments use their own limits.'},
  pediatric:{label:'Pediatrics',cap:4,section:6},
  pacu:{label:'Postanesthesia recovery',cap:2,section:7},
  emergency:{label:'Basic or comprehensive hospital emergency department',section:8,
    review:'Verify 1:4 for patients receiving treatment, 1:2 for critical care and 1:1 RN for critical trauma. Verify triage and applicable base-radio coverage separately.'},
  stepdown:{label:'Step-down',cap:3,section:9},
  telemetry:{label:'Telemetry',cap:4,section:10},
  medsurg:{label:'Medical/surgical',cap:5,section:11},
  specialty:{label:'Specialty care',cap:4,section:12},
  psychiatric:{label:'Psychiatric unit under § 70217',cap:6,section:13},
  primaryClinic:{label:'California licensed primary care clinic',
    review:'Review § 75028. Track the nurse responsible for nursing services and licensed-nurse presence while nursing services are provided.'},
  surgeryCenter:{label:'Freestanding ambulatory surgery center',
    review:'For a Medicare-certified ASC, verify RN availability for emergency treatment whenever a patient is present. Confirm state licensing and service conditions.'},
  dialysisClinic:{label:'Outpatient dialysis clinic',
    review:'For a Medicare-certified dialysis facility, verify RN presence during in-center treatment and staffing appropriate to the care provided.'},
  outpatient:{label:'Hospital outpatient or other service pending review',
    review:'Verify the facility license and service-specific requirements before applying a staffing policy.'}
}
const californiaUnitRule=u=>californiaUnitRules[db.units[u]?.californiaUnitType]
const californiaCensus=(day,u,t)=>day.care?.[u]?casesAt(day,u,t).length:day.acu[u][0]

function californiaStaffingMinimum(day,u,t,scenario){
  const rule=californiaUnitRule(u)
  return rule?.cap?Math.ceil((scenario?.census??californiaCensus(day,u,t))/rule.cap):0
}

function californiaProjectedCount(roster,u,t){
  return new Set(roster.filter(x=>x.u===u&&x.a<=t&&t<x.b).map(x=>x.i)).size
}

function californiaShortages(day,u,ticks,availableAt){
  if(!californiaUnitRule(u)?.cap)return []
  const gaps=[]
  for(let i=0;i<ticks.length-1;i++){
    const a=ticks[i],b=ticks[i+1]
    const n=californiaStaffingMinimum(day,u,a)-availableAt(a)
    if(n<=0)continue
    const prior=gaps.at(-1)
    if(prior?.b===a&&prior.n===n)prior.b=b
    else gaps.push({a,b,n})
  }
  return gaps
}

function californiaProjectedShortages(day,u,from,until,roster){
  if(!californiaUnitRule(u)?.cap||from>=until)return []
  const shifts=roster.filter(x=>x.u===u)
  const ticks=new Set([from,until])
  for(const x of shifts.concat(day.care?.[u]??[])){
    if(from<x.a&&x.a<until)ticks.add(x.a)
    if(from<x.b&&x.b<until)ticks.add(x.b)
  }
  return californiaShortages(day,u,[...ticks].sort((a,b)=>a-b),t=>californiaProjectedCount(shifts,u,t))
}
function californiaGapList(gaps,label){
  return gaps.length?`<div class=shortage><b>${label}</b>${gaps.map(({a,b,n})=>
    `<p>${tm(a)}–${tm(b)} · ${n} short</p>`).join('')}</div>`:''
}

function californiaCoverageNotice(day,u,t,available,mode,physical){
  const rule=californiaUnitRule(u)
  if(!rule)return ''
  const reference=rule.section?` · 22 CCR § 70217(a)(${rule.section})`:''
  if(!rule.cap){
    const needsPresence=db.units[u].californiaUnitType==='emergency'&&Number.isInteger(physical)&&
      californiaCensus(day,u,t)>0&&physical<2
    return `<p class=shortage><b>Staffing review required</b> · ${rule.label}${reference}. ${rule.review}</p>
      ${needsPresence?`<p class=shortage>Below California ED presence minimum in recorded data · ${physical}/2 eligible RNs checked in.</p>`:''}`
  }
  const floor=californiaStaffingMinimum(day,u,t), short=Math.max(0,floor-available)
  const clinician=rule.rnOnly?'RN':'licensed nurse'
  return `<p${short?' class=shortage':''}><b>${short?'Below California staffing minimum':'California staffing minimum'}</b>
    · ${available} ${mode} / ${floor} required${short?` · ${short} short`:''}
    · ${rule.label}, 1 ${clinician} to ${rule.cap} patients${reference}
    <br><small>Based on recorded demo census and RN coverage. Review individual assignments and licensure mix separately.</small></p>`
}

function editCaliforniaUnitType(u){
  if(!canSetSafeguards()||failed)return
  const unit=db.units[u]
  if(!unit)return
  const pick=opt('','Unmapped · review applicability',unit.californiaUnitType??'')+
    Object.entries(californiaUnitRules).map(([key,r])=>opt(key,r.label,unit.californiaUnitType)).join('')
  modal('California staffing classification',`<p>${U[u]} · Select the classification that matches the licensed service.</p>`+
    sel('California unit type','californiaUnitType',pick)+
    `<p>Single-ratio units use the state cap as an additional staffing floor. Mixed services require separate evidence. Read <a href="${californiaStaffingSource}">22 CCR § 70217</a>.</p>`,v=>{
    if(failed||db.units[u]!==unit)return 'The unit changed. Open the editor again.'
    if(v.californiaUnitType&&!Object.hasOwn(californiaUnitRules,v.californiaUnitType))return 'Select a supported classification.'
    if(v.californiaUnitType)unit.californiaUnitType=v.californiaUnitType
    else delete unit.californiaUnitType
    persist('California staffing classification · '+unit.name+' · '+(californiaUnitRule(u)?.label??'Unmapped'),true)
  },'Save classification')
}
