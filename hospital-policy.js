tabs.push('Hospital policies')
navIcons.push('hospital')
for(const i of [0,1,3,5])roles[i][2].push(29)

const policyEditors=()=>[0,1].includes(role)
const defaultBreakRules=[
  {type:'Rest',threshold:240,offset:105,duration:15},
  {type:'Meal',threshold:360,offset:240,duration:30},
  {type:'Rest',threshold:480,offset:390,duration:15},
  {type:'Rest',threshold:660,offset:570,duration:15}
]
const rankCriteria={
  ot:'Lowest overtime',handoffs:'Fewest patient handoffs',daily:'Shortest projected day',
  pool:'Float pool first',transfer:'Pickup before transfer',preferred:'Most preferred minutes',
  weekly:'Shortest projected week'
}
const defaultHospitalPolicy={
  scheduling:{floatTravel:15,publicationHours:24,weekStart:1,swapLimit:2400,reportShiftChange:1140,rank:Object.keys(rankCriteria)},
  payroll:{threshold:2400,premiumPercent:50,paidTravel:true,meal:'relief',rates:sampleRates},
  escalation:{routineMinutes:60,urgentMinutes:15,routineOwner:0,urgentOwner:2,backup:3,final:5,liveCopy:3},
  clinical:{basePoints:1,extraPoints:1},
  breaks:defaultBreakRules
}
const hospitalPolicy=group=>db.hospitalPolicy?.[group]??defaultHospitalPolicy[group]
const weekStartDay=d=>plus(d,-((new Date(d+'T12:00:00').getDay()-hospitalPolicy('scheduling').weekStart+7)%7))
const payrollThreshold=()=>hospitalPolicy('payroll').threshold
const payrollPremium=()=>hospitalPolicy('payroll').premiumPercent/100
const payrollRate=kind=>hospitalPolicy('payroll').rates[kind]
const floatTravelDefault=()=>hospitalPolicy('scheduling').floatTravel
const noticeHours=()=>hospitalPolicy('scheduling').publicationHours
const baselinePoints=high=>hospitalPolicy('clinical').basePoints+(high?hospitalPolicy('clinical').extraPoints:0)
const higherAcuityAfter=u=>db.units[u]?.highAcuityAfter??u===1
const higherAcuityAt=(u,t,boundary)=>higherAcuityAfter(u)?t>=boundary:t<boundary

function saveHospitalPolicy(group,value){
  if(!policyEditors()||failed)return
  const prior=db.hospitalPolicy??{revision:0}
  db.hospitalPolicy={...prior,[group]:value,revision:prior.revision+1}
  persist('Hospital policy · '+group+' · revision '+db.hospitalPolicy.revision,true)
}

function hospitalPoliciesBoard(){
  if(![0,1,3,5].includes(role))return ''
  const {floatTravel,publicationHours,weekStart,swapLimit}=hospitalPolicy('scheduling')
  const p=hospitalPolicy('payroll'), e=hospitalPolicy('escalation')
  const rows=[
    ['Scheduling',`${floatTravel} min default travel · ${publicationHours} h roster response · Week starts ${policyWeekdays[weekStart]} · ${swapLimit} min swap threshold`,'editSchedulingPolicy()'],
    ['Clinical workload',`${cap()} points per RN · ${baselinePoints(false)} base and ${baselinePoints(true)} high-acuity points per patient`,'editClinicalPolicy()'],
    ['Relief and meals',`${hospitalPolicy('breaks').length} automatic break rules`,'editBreakPolicy()'],
    ['Pay rules',`${p.threshold} min weekly premium threshold · ${p.premiumPercent}% premium · Travel ${p.paidTravel?'paid':'unpaid'}`,'editPayrollPolicy()'],
    ['Incident routing',`${e.routineMinutes} min routine · ${e.urgentMinutes} min urgent`,'editEscalationPolicy()']
  ]
  return `<section class=pad><h2>${esc(db.name)}</h2><p>Policy revision ${db.hospitalPolicy?.revision??0}. Current calculations use the saved settings for this hospital.</p>
    ${rows.map(([label,summary,action])=>`<div class="list row"><div><b>${label}</b><p>${summary}</p></div>
      ${policyEditors()?`<button class=right onclick="${action}">Edit ${label.toLowerCase()}</button>`:''}</div>`).join('')}
    ${cbaPolicyRow()}
    ${priorityPolicyRow()}
    <div class="row next">${[0,1].includes(role)?'<button onclick="go(25)">Unit staffing safeguards</button>':''}
    ${role===1?'<button onclick="editWorkPolicy()">Work limits</button>':''}
    ${role===0?'<button onclick="go(12)">Unit credentials and cost centers</button>':''}</div></section>`
}

const policyWeekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const policyNumber=(name,label,value,min,max,step=1)=>`<label>${label}<input name="${name}" type=number required min=${min} max=${max} step=${step} value="${value}"></label>`
function policyIntegers(v,limits){
  return Object.entries(limits).every(([key,[min,max]])=>v[key]!==''&&Number.isInteger(+v[key])&&+v[key]>=min&&+v[key]<=max)
}

function editSchedulingPolicy(){
  if(!policyEditors()||failed)return
  const p=hospitalPolicy('scheduling')
  const limits={floatTravel:[1,120],publicationHours:[1,168],swapLimit:[0,10080],weekStart:[0,6]}
  modal('Scheduling policy',
    policyNumber('floatTravel','Default float travel per direction (minutes)',p.floatTravel,...limits.floatTravel)+
    policyNumber('publicationHours','Default roster response (hours)',p.publicationHours,...limits.publicationHours)+
    policyNumber('swapLimit','Weekly swap threshold with work limits paused (min)',p.swapLimit,...limits.swapLimit)+
    sel('Staffing week starts','weekStart',policyWeekdays.map((d,i)=>opt(i,d,p.weekStart)).join(''))+
    time('Report day shift ends','reportShiftChange',p.reportShiftChange??1140)+
    p.rank.map((key,i)=>sel('Candidate ranking priority '+(i+1),'rank'+i,
      Object.entries(rankCriteria).map(([id,label])=>opt(id,label,key)).join(''))).join(''),v=>{
    const reportShiftChange=min(v.reportShiftChange)
    if(!policyIntegers(v,limits)||!(420<reportShiftChange&&reportShiftChange<1860))return 'Enter valid scheduling settings and a shift split inside the staffing day.'
    const rank=p.rank.map((_,i)=>v['rank'+i])
    if(new Set(rank).size!==p.rank.length||rank.some(key=>!Object.hasOwn(rankCriteria,key)))return 'Use each ranking criterion once.'
    saveHospitalPolicy('scheduling',{...Object.fromEntries(Object.keys(limits).map(k=>[k,+v[k]])),rank,reportShiftChange})
  },'Save scheduling policy')
}

function editClinicalPolicy(){
  if(!policyEditors()||failed)return
  const p=hospitalPolicy('clinical'), limits={basePoints:[1,4],extraPoints:[0,4],points:[1,10]}
  modal('Clinical workload policy',
    policyNumber('points','Workload points per RN',cap(),...limits.points)+
    policyNumber('basePoints','Base points per patient',p.basePoints,...limits.basePoints)+
    policyNumber('extraPoints','Additional points per high-acuity patient',p.extraPoints,...limits.extraPoints),v=>{
    if(!policyIntegers(v,limits))return 'Enter valid whole workload points.'
    db.points=+v.points
    saveHospitalPolicy('clinical',{basePoints:+v.basePoints,extraPoints:+v.extraPoints})
  },'Save clinical policy')
}

function editBreakPolicy(){
  if(!policyEditors()||failed)return
  const original=hospitalPolicy('breaks')
  const rules=Array.from({length:8},(_,i)=>original[i]??{type:'Off',threshold:0,offset:0,duration:15})
  modal('Automatic break rules',rules.map((r,i)=>`<fieldset><legend>Rule ${i+1}</legend>
    ${sel('Type','type'+i,['Off','Rest','Meal'].map(type=>opt(type,type,r.type)).join(''))}
    ${policyNumber('threshold'+i,'Minimum tour (minutes)',r.threshold,0,1440)}
    ${policyNumber('offset'+i,'Target minutes from tour start',r.offset,0,1439)}
    ${policyNumber('duration'+i,'Break duration (minutes)',r.duration,1,180)}</fieldset>`).join(''),v=>{
    const configured=rules.map((_,i)=>({type:v['type'+i],threshold:+v['threshold'+i],offset:+v['offset'+i],duration:+v['duration'+i]}))
      .filter(r=>r.type!=='Off')
    if(configured.some(r=>!['Rest','Meal'].includes(r.type)||!Number.isInteger(r.threshold)||r.threshold<0||r.threshold>1440||
      !Number.isInteger(r.offset)||r.offset<0||r.offset>=1440||!Number.isInteger(r.duration)||r.duration<1||r.duration>180||
      r.offset+r.duration>1440))return 'Enter valid whole minutes for each active rule.'
    if(new Set(configured.map(r=>r.offset)).size!==configured.length)return 'Use a different start offset for each active rule.'
    saveHospitalPolicy('breaks',configured)
  },'Save break policy')
}

function editPayrollPolicy(){
  if(!policyEditors()||failed)return
  const p=hospitalPolicy('payroll'), limits={threshold:[0,10080],premiumPercent:[0,300]}
  const meals={relief:'Unpaid only with verified relief',paid:'Always paid',unpaid:'Unpaid when punched'}
  modal('Payroll policy',
    policyNumber('threshold','Weekly premium starts after (minutes)',p.threshold,...limits.threshold)+
    policyNumber('premiumPercent','Premium above base pay (%)',p.premiumPercent,...limits.premiumPercent)+
    `<label><input type=checkbox name=paidTravel ${p.paidTravel?'checked':''}> Pay recorded travel</label>`+
    sel('Meal treatment','meal',Object.entries(meals).map(([key,label])=>opt(key,label,p.meal)).join(''))+
    `<label>Paying travel cost center<input name=travelCenter maxlength=36 value="${esc(p.travelCenter??db.id+'-TRAVEL')}" required></label>`+
    classes.map((kind,i)=>policyNumber('rate'+i,kind+' base rate (USD/hour)',p.rates[kind],1,1000,0.01)).join(''),v=>{
    const rates=Object.fromEntries(classes.map((kind,i)=>[kind,+v['rate'+i]]))
    if(!policyIntegers(v,limits)||!Object.hasOwn(meals,v.meal)||!v.travelCenter.trim()||
      Object.values(rates).some(n=>!Number.isFinite(n)||n<1||n>1000))return 'Enter valid earning rates and allocation settings.'
    saveHospitalPolicy('payroll',{threshold:+v.threshold,premiumPercent:+v.premiumPercent,
      paidTravel:Boolean(v.paidTravel),meal:v.meal,travelCenter:v.travelCenter.trim(),rates})
  },'Save payroll policy')
}

function editEscalationPolicy(){
  if(!policyEditors()||failed)return
  const p=hospitalPolicy('escalation')
  const allowed=[0,1,2,3,5]
  const picker=(name,label,copy=false)=>sel(label,name,(copy?opt(-1,'No copy',p[name]):'')+
    allowed.map(i=>opt(i,roles[i][1],p[name])).join(''))
  modal('Incident routing policy',policyNumber('routineMinutes','Routine response (minutes)',p.routineMinutes,1,1440)+
    policyNumber('urgentMinutes','Urgent response (minutes)',p.urgentMinutes,1,1440)+
    picker('routineOwner','Routine owner')+picker('urgentOwner','Urgent owner')+
    picker('backup','Backup owner')+picker('final','Final owner')+picker('liveCopy','Copy live shortages to',true),v=>{
    const keys=['routineOwner','urgentOwner','backup','final','liveCopy']
    if(!policyIntegers(v,{routineMinutes:[1,1440],urgentMinutes:[1,1440]})||
      keys.some(key=>!(key==='liveCopy'?[-1,...allowed]:allowed).includes(+v[key])))return 'Choose valid deadlines and owner roles.'
    saveHospitalPolicy('escalation',{routineMinutes:+v.routineMinutes,urgentMinutes:+v.urgentMinutes,
      ...Object.fromEntries(keys.map(key=>[key,+v[key]]))})
  },'Save incident policy')
}
