// One synthetic bargaining unit. CBA overtime here governs pickup approval, not payroll.
const sampleBargainingUnit='sample-rn'
const sampleAgreement={
  version:0,effective:'0001-01-01',rest:600,daily:480,weekly:2400,
  restClause:'Article 4.1',dailyClause:'Article 5.1',weeklyClause:'Article 5.2',overtimeAction:'approval'
}
const agreementVersions=()=>db.collectiveAgreements??[]
const cbaFields={rest:['Minimum rest (minutes)',0,1440],daily:['Daily overtime after (minutes)',0,1440],
  weekly:['Weekly overtime after (minutes)',0,10080]}

function agreementAt(d){
  return agreementVersions().reduce((current,row)=>
    row.effective<=d&&row.effective>=current.effective?row:current,sampleAgreement)
}
function editCollectiveAgreement(){
  if(!canApproveWork()||failed)return
  const p=agreementAt(date)
  modal('Sample RN collective bargaining agreement',
    `<p>These are sample clauses for the Sample RN bargaining unit at ${esc(db.name)}.</p>
      <label>Effective staffing date<input name=effective type=date required value="${date}"></label>`+
    Object.entries(cbaFields).map(([key,[label,min,max]])=>policyNumber(key,label,p[key],min,max)+
      `<label>${label.split(' (')[0]} clause<input name="${key}Clause" maxlength=60 required value="${esc(p[key+'Clause'])}"></label>`).join('')+
    sel('When a pickup adds overtime','overtimeAction',
      opt('approval','Require Nurse Manager approval',p.overtimeAction)+opt('block','Block the pickup',p.overtimeAction)),v=>{
    const limits=Object.fromEntries(Object.entries(cbaFields).map(([key,[,min,max]])=>[key,[min,max]]))
    if(!/^\d{4}-\d\d-\d\d$/.test(v.effective)||!policyIntegers(v,limits)||
      !['approval','block'].includes(v.overtimeAction)||
      Object.keys(cbaFields).some(k=>!v[k+'Clause'].trim()))return 'Enter an effective date, valid whole minutes, and clause references.'
    const settings=Object.keys(cbaFields).flatMap(k=>[[k,+v[k]],[k+'Clause',v[k+'Clause'].trim()]])
    db.collectiveAgreements??=[]
    const version=(db.collectiveAgreements.at(-1)?.version??0)+1
    db.collectiveAgreements.push({version,effective:v.effective,overtimeAction:v.overtimeAction,...Object.fromEntries(settings)})
    persist('Sample RN agreement revision '+version+' · Effective '+v.effective,true)
  },'Save agreement revision')
}
function cbaPolicyRow(){
  const p=agreementAt(date), members=db.staff.filter(n=>n.bargainingUnit===sampleBargainingUnit).length
  return `<div class="list row"><div><b>Sample RN bargaining unit</b>
    <p>${members} enrolled · ${p.version?'Revision '+p.version:'Sample defaults'} · ${p.rest} min minimum rest
      · Overtime after ${p.daily} daily or ${p.weekly} weekly minutes</p>
    ${canApproveWork()?'<small>Assign membership from the nurse profile.</small>':''}</div>
    ${canApproveWork()?'<button class=right onclick="editCollectiveAgreement()">Edit CBA rules</button>':''}</div>`
}
function pickupAgreement(r){
  if(!r.pickup||!(420<=r.a&&r.a<r.b&&r.b<=1860))return null
  const i=staffIndex(r), worker=db.staff[i]
  if(worker?.bargainingUnit!==sampleBargainingUnit)return null
  const p=agreementAt(r.d)
  const week=weekStartDay(r.d), start=absoluteMinute(r.d,r.a), end=absoluteMinute(r.d,r.b)
  const days=new Map()
  const load=d=>{
    if(!days.has(d)){
      const day=readDay(d)
      days.set(d,combinedDuty(day,day.s,i))
    }
    return days.get(d)
  }
  const selected=load(r.d)
  const overlaps=selected.actual.some(s=>intersects(r.a,r.b,s.a,s.b))
  const pickup={i,u:r.u,a:r.a,b:r.b}
  const day=readDay(r.d)
  const after=combinedDuty(day,day.s.concat(pickup),i)
  const weekly=Array.from({length:7},(_,n)=>load(plus(week,n)).minutes).reduce((n,m)=>n+m,0)
  const nearby=[-2,-1,0,1,2].flatMap(n=>{
    const d=plus(r.d,n)
    return load(d).duty.map(x=>({a:absoluteMinute(d,x.a),b:absoluteMinute(d,x.b)}))
  })
  const beforeTours=mergeDuty(nearby)
  const afterTours=mergeDuty(nearby.concat({a:start,b:end}))
  const beforeGaps=new Set(restGaps(beforeTours).map(g=>g.a+':'+g.b))
  const rest=restGaps(afterTours)
    .filter(g=>!beforeGaps.has(g.a+':'+g.b)&&(intersects(start,end,g.left.a,g.left.b)||intersects(start,end,g.right.a,g.right.b)))
    .map(g=>g.b-g.a)

  function hoursCheck(key,before,after){
    const limit=p[key], added=Math.max(0,after-limit)-Math.max(0,before-limit)
    return {clause:p[key+'Clause'],limit,before,after,added:Math.max(0,added)}
  }
  return {version:p.version,effective:p.effective,overtimeAction:p.overtimeAction,overlaps,
    rest:{clause:p.restClause,limit:p.rest,minutes:rest.length?Math.min(...rest):null},
    daily:hoursCheck('daily',selected.minutes,after.minutes),
    weekly:hoursCheck('weekly',weekly,weekly-selected.minutes+after.minutes)}
}
const cbaOvertime=review=>Boolean(review&&(review.daily.added||review.weekly.added))
const cbaNeedsManager=review=>cbaOvertime(review)&&review.overtimeAction==='approval'
function cbaBlock(review){
  if(!review)return ''
  const {rest}=review
  if(review.overlaps)return 'CBA review · Pickup overlaps recorded duty.'
  if(rest.minutes!==null&&rest.minutes<rest.limit)
    return `${rest.clause} · ${rest.minutes} min rest. Agreement minimum ${rest.limit} min. Pickup blocked.`
  if(review.overtimeAction==='block'&&cbaOvertime(review)){
    const clauses=[review.daily,review.weekly].filter(x=>x.added).map(x=>x.clause).join(' / ')
    return clauses+' · Agreement blocks pickups that add overtime.'
  }
  return ''
}
function cbaSummary(review,label='CBA review'){
  if(!review)return ''
  const {rest,daily,weekly}=review,block=cbaBlock(review)
  const overtime=(name,x)=>`<li>${esc(x.clause)} · ${name} overtime after ${x.limit} min. Projected ${x.after} min${x.added?' · '+x.added+' added overtime min':''}.</li>`
  return `<div class=cba-review><b>${label} · Sample RN bargaining unit · ${review.version?'Revision '+review.version:'Sample defaults'}</b>
    <ul><li>${esc(rest.clause)} · Minimum rest ${rest.limit} min. ${rest.minutes===null?'No rest gap shortened by this pickup.':'Shortest affected rest '+rest.minutes+' min.'}</li>
    ${overtime('Daily',daily)}${overtime('Weekly',weekly)}</ul>
    ${block?`<p class=danger>${esc(block)}</p>`:
      cbaNeedsManager(review)?'<p>Nurse Manager approval required for added CBA overtime.</p>':''}</div>`
}
