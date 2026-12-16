tabs.push('Call-outs')
navIcons.push('alert')
for(const i of [0,1,2,3,4])roles[i][2].push(23)

const callouts=()=>db.callouts||[]
const mayReportCallout=()=>role<5

function calloutConflict(id,d,a,b){
  return callouts().some(c=>c.employeeId===id&&c.d===d&&intersects(a,b,c.a,c.b))?'Recorded call-out overlaps this interval.':''
}

function calloutAssignments(d){
  const published=latestVersion(d)
  const draft=readDay(d).s
  const slots=(published?.snapshot.segments??[]).map(x=>({x,source:published.id}))
  for(const row of draft){
    const x=publicationSegment(row)
    if(!slots.some(s=>s.x.id===x.id&&assignmentKey(s.x)===assignmentKey(x)))slots.push({x,row})
  }
  return slots.filter(({x})=>x.role==='RN'&&(role!==4||x.employeeId===db.staff[selfId].id))
}
function reportCallout(){
  if(!mayReportCallout()||failed)return
  const d=date,slots=calloutAssignments(d)
  if(!slots.length)return showBlock('There are no reportable RN assignments for this date.')
  const label=({x,source})=>x.employeeName+' · '+x.location+' · '+tm(x.a)+'–'+tm(x.b)+' · '+(source?'Published':'Current plan')
  modal('Report call-out',`<p>${pretty(d)} · Times before 07:00 fall on the next morning.</p>
    ${sel('Affected assignment','assignment',slots.map((x,i)=>opt(i,label(x),0)).join(''))}
    <div class=pair>${time('Unavailable from','a',420)+time('Unavailable until','b',1140)}</div>
    <label>Expected return (optional)<input type=time name=expected></label>
    <p>Reporting removes these minutes from projected coverage and opens a linked replacement request. For active care, contact the charge nurse or supervisor immediately and review patient assignments.</p>`,v=>{
    const selected=slots[+v.assignment],x=selected?.x
    const a=min(v.a),b=timeEnd(v.b),expected=v.expected?timeEnd(v.expected):null
    if(failed||date!==d||!x||!mayReportCallout()||role===4&&x.employeeId!==db.staff[selfId].id)
      return 'Select the affected assignment again.'
    if(!(a>=x.a&&a<b&&b<=x.b))return 'Choose an interval inside the selected assignment.'
    if(expected!==null&&expected<b)return 'Expected return must be at or after the unavailable interval.'
    if(calloutConflict(x.employeeId,d,a,b))return 'A call-out already covers some of these minutes.'
    const u=db.units.findIndex(unit=>unit.id===x.unitId)
    if(u<0)return 'The unit is unavailable.'
    if(!selected.source&&!readDay(d).s.includes(selected.row))return 'The assignment changed. Review it again.'
    const callout={id:uuid(),d,unitId:x.unitId,employeeId:x.employeeId,segmentId:x.id||(selected.row.id??=uuid()),
      a,b,reportedAt:new Date().toISOString(),reporter:identity(role),reporterRole:role}
    if(selected.source)callout.publicationId=selected.source
    if(expected!==null)callout.expected=expected
    db.callouts??=[]
    db.callouts.unshift(callout)
    replacementRequest(callout,u,a,b)
  },'Report and request replacement')
  const form=$('form').elements
  function selectInterval(){
    const {x}=slots[+form.assignment.value]
    form.a.value=wall(Math.max(x.a,atMinute<x.b?atMinute:x.a))
    form.b.value=wall(x.b)
  }
  form.assignment.onchange=selectInterval
  selectInterval()
}
function replacementRequest(c,u,a,b){
  const r=addCoverageRequest(c.d,u,a,b,'Urgent','Call-out')
  r.calloutId=c.id
  stepJob(r,'Open','Call-out reported · Replacement requested',23)
}
function calloutJobs(c){
  return jobs().filter(r=>r.calloutId===c.id)
}
function replacementRemainder(c){
  const covered=calloutJobs(c).filter(r=>r.state==='Confirmed').map(r=>({a:r.arrival,b:r.b}))
  return subtractDuty([{a:c.a,b:c.b}],covered)
}
function replacementWindows(c){
  const confirmedAt=Math.max(420,...calloutJobs(c).filter(r=>r.state==='Confirmed').map(r=>r.arrival))
  const from=Math.max(confirmedAt,c.d===date?atMinute:420)
  return replacementRemainder(c).map(x=>({a:Math.max(x.a,from),b:x.b})).filter(x=>x.a<x.b)
}
function requestRemainingCallout(id){
  if(failed||!(coordinator()||lead()))return
  const c=callouts().find(x=>x.id===id)
  if(!c||calloutJobs(c).some(r=>!closed(r)))return
  const u=db.units.findIndex(x=>x.id===c.unitId)
  const windows=replacementWindows(c)
  if(!windows.length||u<0)return
  modal('Request remaining replacement',sel('Unfilled interval','part',windows.map((x,i)=>opt(i,tm(x.a)+'–'+tm(x.b),0)).join('')),v=>{
    const x=windows[+v.part]
    if(failed||!x||calloutJobs(c).some(r=>!closed(r))||
      !replacementWindows(c).some(g=>g.a<=x.a&&x.b<=g.b))return 'The replacement status changed. Review the call-out.'
    replacementRequest(c,u,x.a,x.b)
  },'Request replacement')
}
function calloutBoard(){
  const me=db.staff[selfId].id
  const rows=callouts().filter(c=>c.d===date&&(role!==4||c.employeeId===me))
  return `<section class="pad row next"><b>${pretty(date)}</b>
    ${mayReportCallout()?'<button class="right primary" onclick="reportCallout()">Report call-out</button>':''}</section>
    ${role!==4?timeControls():''}
    ${rows.map(c=>{
      const u=db.units.findIndex(x=>x.id===c.unitId),linked=calloutJobs(c)
      const remaining=replacementRemainder(c)
      const open=linked.find(r=>!closed(r))
      const uncovered=gaps(u,D.s,D).filter(g=>intersects(g.a,g.b,c.a,c.b))
      return `<section class="pad next"><div class=row><h2>${nurseName(c.employeeId)} · ${U[u]}</h2>
        <span class="badge ${remaining.length?'warn':''}">${remaining.length?'Replacement pending':'Replacement confirmed'}</span></div>
        <p>Unavailable ${tm(c.a)}–${tm(c.b)} · ${c.expected===undefined?'Return unconfirmed':'Expected return '+tm(c.expected)}</p>
        <p>Reported by ${esc(c.reporter)} · ${publicationTime(c.reportedAt)}</p>
        ${remaining.map(x=>`<p>Replacement unconfirmed · ${tm(x.a)}–${tm(x.b)}</p>`).join('')}
        ${uncovered.map(g=>`<p class=shortage>${Math.min(g.b,c.b)-Math.max(g.a,c.a)} min · ${g.n} RN short · ${tm(Math.max(g.a,c.a))}–${tm(Math.min(g.b,c.b))}</p>`).join('')}
        ${role!==4?`<p>Charge nurse or supervisor · Review handoff and patient assignments</p>
          <div class=row><button onclick="openWard(${u})">Review patient assignments</button>
          <button onclick="go(15)">Staffing requests</button>
          ${!open&&(coordinator()||lead())&&replacementWindows(c).length?`<button onclick="requestRemainingCallout('${c.id}')">Request remaining replacement</button>`:''}</div>`:''}
        <details><summary>Replacement history</summary>${linked.map(r=>
          `<p>${tm(r.a)}–${tm(r.b)} · ${r.state}${r.arrival?' · Care accepted '+tm(r.arrival):''}</p>`).join('')}</details>
      </section>`
    }).join('')||'<p class=pad>No call-outs for this staffing date.</p>'}`
}
function calloutAlerts(){
  if(![0,1,2,3].includes(role))return ''
  const list=callouts().filter(c=>c.d===date&&replacementRemainder(c).length)
  return list.length?`<section class="row pad next"><b>${list.length} call-outs awaiting replacement</b>
    <button onclick="go(23)">Review call-outs and handoffs</button></section>`:''
}
