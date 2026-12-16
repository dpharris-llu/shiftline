// Aggregate verified staffing history without patient or employee identifiers.
tabs.push('Operations reports')
navIcons.push('graph')
for(const i of [0,1,2,3,5])roles[i][2].push(28)

let reportUnit=-1, reportShift='Day shift', reportSnapshot=''
const reportRule='shiftline-coverage-v1'
const reportReader=()=>[0,1,2,3,5].includes(role)
const reportReviewer=()=>[0,1,3,5].includes(role)
const demandAdjustments=()=>db.demandAdjustments??[]

function activeDemandAdjustments(day,u,t){
  const d=rosterDate(day), id=db.units[u].id
  return demandAdjustments().filter(r=>r.approved&&r.d===d&&r.unitId===id&&(t==null||r.a<=t&&t<r.b))
}
function adjustedRequirement(day,u,t,floor){
  return activeDemandAdjustments(day,u,t).reduce((n,r)=>Math.max(n,r.requested),floor)
}
function demandAdjustmentTicks(day,u){
  return activeDemandAdjustments(day,u).flatMap(r=>[r.a,r.b])
}

function requestDemandAdjustment(){
  if(![1,2].includes(role))return
  modal('Request staffing adjustment',sel('Unit','unit',units(Math.max(0,reportUnit)))+
    time('Starts','start',420)+time('Expires','end',1140)+
    '<label>Requested RN count<input name=count type=number min=0 max=100 required></label>'+
    sel('Reason code','reason', ['Clinical workload','Safety concern','Source correction request'].map(s=>opt(s,s)).join(''))+
    '<label>Reviewer note<input name=note maxlength=180 required></label>',v=>{
    const u=+v.unit, a=min(v.start), b=timeEnd(v.end), requested=+v.count
    if(!(420<=a&&a<b&&b<=1860)||!v.note.trim())return 'Enter a valid staffing window and a note.'
    const ticks=liveCoverageTicks(D,u,a,b)
    const floor=Math.max(...ticks.slice(0,-1).map(t=>required(u,t,D)))
    const approved=requested>=floor&&role===1
    const outcome=requested<floor?`Binding staffing requirement is ${floor} RNs`:
      approved?'Manager approved':'Manager approval required'
    const record={id:uuid(),d:date,unitId:db.units[u].id,a,b,requested,floor,approved,outcome,
      reason:v.reason,note:v.note.trim(),actor:identity(role),at:new Date().toISOString(),rule:reportRule}
    db.demandAdjustments??=[]
    db.demandAdjustments.push(record)
    persist('Staffing adjustment · '+outcome,true)
  },'Record adjustment')
}

function approveDemandAdjustment(id){
  const record=demandAdjustments().find(r=>r.id===id)
  if(role!==1||record?.outcome!=='Manager approval required'||record.decision)return
  const day=readDay(record.d),u=db.units.findIndex(unit=>unit.id===record.unitId)
  const ticks=liveCoverageTicks(day,u,record.a,record.b)
  const floor=Math.max(...ticks.slice(0,-1).map(t=>required(u,t,day)))
  record.approved=record.requested>=floor
  record.decision={floor,actor:identity(role),at:new Date().toISOString(),
    outcome:record.approved?'Manager approved':`Binding staffing requirement is ${floor} RNs`}
  persist('Staffing adjustment · '+record.decision.outcome,true)
}

function reportThrough(d){
  const now=new Date(), today=todayKey(), clock=now.getHours()*60+now.getMinutes()
  const staffingDate=clock<420?plus(today,-1):today
  if(d===staffingDate)return clock<420?clock+1440:clock
  return d<staffingDate?1860:420
}

function operationsReport(d,u,shift,until=reportThrough(d)){
  const day=readDay(d)
  const split=hospitalPolicy('scheduling').reportShiftChange??1140
  const [start,end]=shift==='Day shift'?[420,split]:shift==='Night shift'?[split,1860]:[420,1860]
  const stop=Math.min(end,until)
  const visits=indexLiveVisits(day), plannedRoster=coverageRoster(day)
  const acceptedBatches=payrollBatches().filter(b=>b.d===d)
  const rows=db.units.flatMap((unit,index)=>{
    if(u>=0&&u!==index)return []
    const row={unitId:unit.id,unit:unit.name,costCenter:unit.costCenter,verified:0,unknown:0,
      required:0,covered:0,short:0,missed:0,planned:0,worked:0,float:0,plannedCents:0,approvedCents:0}
    const ticks=liveCoverageTicks(day,index,start,stop)
    for(let k=0;k<ticks.length-1;k++){
      const a=ticks[k], minutes=ticks[k+1]-a
      if(acuityStatus(day,index,a)?.state!=='Current'){
        row.unknown+=minutes
        continue
      }
      const need=required(index,a,day), available=liveRosterAt(day,index,a,visits).confirmed.size
      row.verified+=minutes
      row.required+=need*minutes
      row.covered+=Math.min(need,available)*minutes
      row.short+=Math.max(0,need-available)*minutes
    }
    if(stop<=start)return [row]
    for(const shift of plannedRoster.filter(x=>x.u===index&&intersects(x.a,x.b,start,stop))){
      const minutes=Math.min(stop,shift.b)-Math.max(start,shift.a)
      row.planned+=minutes
      row.plannedCents+=minutes*rateFor(db.staff[shift.i].kind)*100/60
    }
    row.missed=breakRows(day).filter(b=>b.u===index&&b.status==='Missed'&&start<=b.a&&b.a<stop).length
    for(const batch of acceptedBatches){
      for(const l of batch.lines.filter(l=>l.workedUnit===unit.id&&l.minutes!==0&&payrollStatus(l)==='Accepted')){
        for(const segment of l.segments){
          if(!intersects(segment.a,segment.b,start,stop))continue
          const minutes=Math.sign(l.minutes)*(Math.min(stop,segment.b)-Math.max(start,segment.a))
          row.worked+=minutes
          row.approvedCents+=minutes*batch.rate*100/60
          if(l.code==='BASE'&&unit.id!==batch.homeUnitId)row.float+=minutes
        }
      }
    }
    row.plannedCents=Math.round(row.plannedCents)
    row.approvedCents=Math.round(row.approvedCents)
    return [row]
  })
  return {d,unitId:db.units[u]?.id??'',shift,until,window:{a:start,b:end},at:new Date().toISOString(),
    zone:Intl.DateTimeFormat().resolvedOptions().timeZone,rule:reportRule,rows}
}

const reportCoverage=row=>row.required?(100*row.covered/row.required).toFixed(1)+'%':
  row.verified?(row.unknown?'Unavailable · zero verified demand, some minutes unverified':'Unavailable · verified zero demand'):
  (row.unknown?'Unavailable · demand unverified':'Unavailable · no elapsed interval')

const reportHistory=()=>db.operationsReports??[]
function reportScope(){
  const previous=reportHistory().find(r=>r.id===reportSnapshot)
  return previous??operationsReport(date,reportUnit,reportShift)
}
function saveOperationsReport(){
  if(!reportReviewer()||reportSnapshot)return
  const snapshot={id:uuid(),actor:identity(role),...reportScope()}
  db.operationsReports??=[]
  db.operationsReports.push(snapshot)
  reportSnapshot=snapshot.id
  persist('Saved operations report as known at run time',true)
}
function downloadOperationsReport(){
  if(!reportReviewer())return
  const report=reportScope()
  downloadShiftlineCsv('shiftline-operations-'+report.d+'.csv',[
    ['Hospital','Staffing date','Shift','Run at','Time zone','Rule','Unit','Cost center','Verified minutes','Unverified minutes','Required RN-min','Covered RN-min','Uncovered RN-hours','Verified coverage','Worked minutes','Planned minutes','Float minutes','Missed relief','Estimated base cost variance USD'],
    ...report.rows.map(r=>[db.id,report.d,report.shift,report.at,report.zone,report.rule,r.unit,r.costCenter,r.verified,r.unknown,
      r.required,r.covered,payHours(r.short),reportCoverage(r),r.worked,r.planned,r.float,r.missed,
      r.worked?((r.approvedCents-r.plannedCents)/100).toFixed(2):'Unavailable'])
  ])
}

function staffingAdjustmentNotice(){
  if(![0,3].includes(role))return ''
  const pending=demandAdjustments().filter(r=>r.d===date&&r.approved&&r.b>atMinute)
  return pending.length?`<div class="row list"><b>${pending.length} approved staffing adjustment${pending.length===1?'':'s'}</b>
    <button class="right link" onclick="go(28)">Review staffing adjustments</button></div>`:''
}

function operationsReportBoard(){
  if(!reportReader())return ''
  const report=reportScope()
  return `<section class=pad><div class=row><h2>Staffing performance</h2>
    <select aria-label="Report unit" onchange="reportUnit=+this.value;reportSnapshot='';render()">${opt(-1,'All units',reportUnit)+units(reportUnit)}</select>
    <select aria-label="Report shift" onchange="reportShift=this.value;reportSnapshot='';render()">${['Day shift','Night shift','Full staffing day'].map(s=>opt(s,s,reportShift)).join('')}</select>
    <select aria-label="Report history" onchange="reportSnapshot=this.value;render()">${opt('','Current records',reportSnapshot)}${reportHistory().filter(r=>r.d===date).map(r=>opt(r.id,r.shift+' · '+publicationTime(r.at),reportSnapshot)).join('')}</select></div>
    <p>${report.d} · ${report.shift}${report.window?' '+tm(report.window.a)+'–'+tm(report.window.b):''} · Through ${tm(report.until)} · ${esc(report.zone)} · ${esc(report.rule)} · ${reportSnapshot?'As known at ':'Run at '}${publicationTime(report.at)}</p>
    ${reportReviewer()?`<div class=row>${reportSnapshot?'':'<button onclick="saveOperationsReport()">Save as-known snapshot</button>'}<button onclick="downloadOperationsReport()">Download aggregate CSV</button></div>`:''}
    ${report.rows.map(r=>`<article class=list><h3>${esc(r.unit)}</h3>
      <p>Demand met: ${reportCoverage(r)} · ${r.verified} verified and ${r.unknown} unverified minutes</p>
      <p>${payHours(r.short)} uncovered RN-hours · ${r.worked} accepted worked minutes · ${r.planned} planned minutes · ${r.float} float minutes · ${r.missed} missed relief</p>
      <p>Estimated base cost variance: ${r.worked?usd((r.approvedCents-r.plannedCents)/100):'Unavailable · no accepted worked minutes'}</p></article>`).join('')}</section>
    <section class="pad next"><div class=row><h2>Staffing adjustment history</h2>
      ${[1,2].includes(role)?'<button class=right onclick="requestDemandAdjustment()">Request staffing adjustment</button>':''}</div>
      ${demandAdjustments().filter(r=>r.d===date).map(r=>`<div class=list><b>${esc(db.units.find(u=>u.id===r.unitId)?.name)} · ${esc(r.decision?.outcome??r.outcome)}</b>
        <p>${tm(r.a)}–${tm(r.b)} · Requested ${r.requested}, required ${r.floor} · ${esc(r.reason)} · ${esc(r.note)}</p>
        <small>${esc(r.actor)} · ${publicationTime(r.at)}</small>
        ${r.decision?`<p>${esc(r.decision.actor)} · ${publicationTime(r.decision.at)} · Required ${r.decision.floor}</p>`:''}
        ${role===1&&r.outcome==='Manager approval required'&&!r.decision?`<button onclick="approveDemandAdjustment('${r.id}')">Review and approve increase</button>`:''}</div>`).join('')||'<p>No adjustments recorded for this staffing date.</p>'}</section>`
}
