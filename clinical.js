// Clinical plans are scoped to one hospital, staffing day and unit.
tabs.push('Patient assignments')
navIcons.push('users')
for(const id of [0,1,2,3,5]) roles[id][2].push(14)
let ward=0,atMinute=420
const mayPlan=()=>role===2||role===1
const cap=()=>db.points||4
const volume=list=>list.reduce((n,p)=>n+p.points,0)
function casesAt(day,u,t){
  const spans=day.care?.[u]
  if(spans)return spans.filter(p=>p.a<=t&&p.b>t)
  const [c,h,,change]=day.acu[u]
  return Array.from({length:c},(_,i)=>({
    id:db.units[u].id+'-P'+String(i+1).padStart(3,'0'),
    a:420,b:1860,level:0,extra:i<h,dedicated:false,rn:null
  }))
}
function scored(day,u,t){
  const high=higherAcuityAt(u,t,day.acu[u][3])
  return casesAt(day,u,t).map(p=>({...p,points:p.level||baselinePoints(p.extra&&high)}))
}
function caseCount(u,t=atMinute){
  return D.care?.[u]?casesAt(D,u,t).length:D.acu[u][0]
}
function demand(day,u,t){
  const people=scored(day,u,t)
  const shared=people.filter(p=>!p.dedicated)
  return Math.max(day.acu[u][2],people.length-shared.length+Math.ceil(volume(shared)/cap()))
}
function openWard(u){
  ward=u
  go(14)
}
function teamAt(u,t){
  const shifts=withoutAbsences(D.s,date)
  return coverageRoster(D).filter(x=>x.u===u&&x.a<=t&&x.b>t&&db.staff[x.i].skills.includes(u))
    .map(x=>({...db.staff[x.i],relieves:x.relieves,end:x.relieves?x.b:eligibleRoster(D,[shifts.find(y=>y.i===x.i&&y.u===u&&y.a<=t&&y.b>t)])[0].b}))
}
function rosterAt(u,t){
  const team=teamAt(u,t)
  const people=scored(D,u,t)
  // A past link cannot cover a later return after a gap in unit duty.
  for(const p of people){
    const relief=team.find(n=>n.relieves&&n.relieves===p.rn)
    if(relief&&D.s.some(x=>db.staff[x.i].id===p.rn&&x.u===u&&x.a<=p.a&&x.b>t)){p.rn=relief.id;continue}
    const nurse=team.find(n=>n.id===p.rn)
    if(!nurse||calloutConflict(p.rn,date,p.a,t)||!D.s.some(x=>db.staff[x.i].id===p.rn&&x.u===u&&x.a<=p.a&&x.b>t))p.rn=null
  }
  return {team,people}
}
function invalidLoad(list,u=ward){
  if(list.some(p=>p.dedicated))return list.length>1
  const local=staffingPolicy(u)?.ratio||Infinity
  const state=californiaUnitRule(u)?.cap??Infinity
  return list.length>Math.min(local,state)||volume(list)>cap()
}
function laneLoad(list){
  return list.some(p=>p.dedicated)?'Dedicated':volume(list)+' / '+cap()+' pts'
}
function allocation(people,team){
  const loads=new Map(team.map(n=>[n.id,[]]))
  for(const p of [...people].sort((a,b)=>Number(b.dedicated)-Number(a.dedicated)||b.points-a.points)){
    const eligible=team.filter(n=>!invalidLoad([...loads.get(n.id),p]))
    eligible.sort((a,b)=>volume(loads.get(a.id))-volume(loads.get(b.id))||Number(b.id===p.rn)-Number(a.id===p.rn))
    if(eligible.length)loads.get(eligible[0].id).push(p)
  }
  return loads
}
function ensureCare(u){
  D.care??={}
  if(!D.care[u])D.care[u]=casesAt(D,u,420)
  return D.care[u]
}
function changeCase(id,patch,end=1860){
  const rows=ensureCare(ward)
  const idx=rows.findIndex(p=>p.id===id&&p.a<=atMinute&&p.b>atMinute)
  const current=rows[idx]
  const until=Math.min(end,current.b)
  const parts=[]
  if(current.a<atMinute)parts.push({...current,b:atMinute})
  if(patch)parts.push({...current,...patch,a:atMinute,b:until})
  if(until<current.b)parts.push({...current,...patch,a:until,rn:null})
  rows.splice(idx,1,...parts)
}
function writeRN(p,nurse){
  changeCase(p.id,{rn:nurse?.id||null},nurse?.end)
}
function clinicalLog(action){
  persist(db.units[ward].name+' '+tm(atMinute)+' · '+action)
}
function place(id,rn){
  if(!mayPlan())return
  const {team,people}=rosterAt(ward,atMinute)
  const p=people.find(x=>x.id===id),n=team.find(x=>x.id===rn)
  if(!p||p.rn===(rn||null))return
  if(rn&&!n)return 'Nurse unavailable at this time.'
  if(n&&invalidLoad([...people.filter(x=>x.rn===rn),p]))return 'This exceeds capacity or conflicts with dedicated care.'
  writeRN(p,n)
  clinicalLog(id+' → '+(n?.n||'Unassigned'))
}
function dragCase(e,id){e.dataTransfer.setData('text/plain',id)}
function dropCase(e,rn){
  e.preventDefault()
  e.currentTarget.classList.remove('target')
  const msg=place(e.dataTransfer.getData('text/plain'),rn)
  if(msg)$('#careError').textContent=msg
}
function balance(){
  if(!mayPlan())return
  const {team,people}=rosterAt(ward,atMinute),loads=allocation(people,team)
  const open=people.filter(p=>!team.some(n=>loads.get(n.id).includes(p)))
  modal('Review workload plan',`<p>${U[ward]} · ${tm(atMinute)}. Applying this proposal replaces assignments from the displayed minute until the next patient change or the nurse’s shift ends.</p>
  <p class="badge ${open.length?'warn':''}">${open.length} unassigned after balancing</p>
  ${open.length?'<p>'+open.map(p=>esc(p.id)).join(', ')+'</p>':''}
  ${team.map(n=>{
    const list=loads.get(n.id)
    return `<div class=list><b>${esc(n.n)}</b> · ${laneLoad(list)}<p>${list.map(p=>esc(p.id)).join(', ')||'No patients'}</p></div>`
  }).join('')}<p>Dedicated care is placed first. Other cases go to the least loaded eligible nurse who can take them. This heuristic may leave gaps. Review before applying.</p>`,()=>{
    for(const n of team)for(const p of loads.get(n.id))writeRN(p,n)
    for(const p of open)writeRN(p,null)
    clinicalLog('Workload plan applied · '+open.length+' unassigned')
  },'Apply plan')
}
function caseEditor(id){
  if(!mayPlan())return
  const {team,people}=rosterAt(ward,atMinute)
  const p=people.find(x=>x.id===id)
  const options=team.map(n=>{
    const list=people.filter(x=>x.rn===n.id&&x.id!==id)
    return opt(n.id,n.n+' · '+laneLoad(list)+' before this case',p?.rn)
  }).join('')
  modal(p?p.id:'Admit synthetic patient',`<p>${U[ward]} · ${tm(atMinute)}${p?' through '+tm(p.b):''}</p>
    ${sel('Acuity points','level',(p?opt(0,'Follow unit workload window',p.level):'')+[1,2,3,4].map(x=>opt(x,x+' point'+(x===1?'':'s'),p?.level||(!p?1:0))).join(''))}
    <label><input type=checkbox name=dedicated ${p?.dedicated?'checked':''}> Dedicated RN · exclusive assignment</label>
    ${sel('Responsible nurse','rn','<option value="none">Unassigned</option>'+options)}
    <p>Choose Unassigned if the new workload no longer fits. Assignments stop at the next patient change or shift end.</p>`,v=>{
      const n=team.find(x=>x.id===v.rn)
      const high=ward===1?atMinute>=D.acu[ward][3]:atMinute<D.acu[ward][3]
      const updated={level:+v.level,dedicated:!!v.dedicated,rn:n?.id||null}
      const candidate={...updated,points:updated.level||(p?.extra&&high?2:1)}
      if(n&&invalidLoad([...people.filter(x=>x.rn===n.id&&x.id!==id),candidate]))return 'Over capacity or dedicated conflict. Choose another RN or Unassigned.'
      const caseId=id||db.units[ward].id+'-A'+uuid().slice(0,8)
      if(!p)ensureCare(ward).push({id:caseId,a:atMinute,b:1860,extra:false,...updated})
      changeCase(caseId,updated,n?.end)
      clinicalLog(caseId+' · '+(p?'Assessment updated':'Admitted')+' · '+candidate.points+' pts · '+(n?.n||'Unassigned'))
    },p?'Save assessment':'Admit',p?`<button type=button onclick="moveCase('${p.id}')">Transfer or discharge</button>`:'')
}
function moveCase(id){
  if(!mayPlan())return
  dlg.close()
  modal('Transfer or discharge',`<p>${esc(id)} · ${U[ward]} at ${tm(atMinute)}. This ends responsibility and cancels later assessments and assignments for this patient in this unit today. Transfers require a new assignment at the destination.</p>
    ${sel('Destination','dest',opt(-1,'Discharge',-1)+db.units.map((u,i)=>i===ward?'':opt(i,u.name,-1)).join(''))}`,v=>{
      const dest=+v.dest
      const p=scored(D,ward,atMinute).find(x=>x.id===id)
      if(Object.entries(D.care||{}).some(([u,list])=>+u!==ward&&list.some(x=>x.id===id&&x.a>atMinute)))return 'A later transfer already exists. Review the patient at the destination first.'
      const source=ensureCare(ward)
      D.care[ward]=source.filter(x=>x.id!==id||x.a<=atMinute)
      changeCase(id,null)
      if(dest>=0)ensureCare(dest).push({id,a:atMinute,b:1860,extra:false,level:p.points,dedicated:p.dedicated,rn:null})
      clinicalLog(id+' · '+(dest<0?'Discharged':'Transferred to '+db.units[dest].name))
    },'Confirm')
}
function setBoardTime(value){atMinute=min(value);render()}
function timeControls(){
  return `<label>Board time <input type=time aria-label="Board time" value="${wall(atMinute)}" onchange="if(this.value){setBoardTime(this.value)}"></label><small>${pretty(plus(date,atMinute>=1440?1:0))}</small>`
}
function assignments(){
  const {team,people}=rosterAt(ward,atMinute)
  const open=people.filter(p=>!p.rn),busy=team.filter(n=>invalidLoad(people.filter(p=>p.rn===n.id)))
  const temporary=breakRows().some(b=>occupied(b)&&b.u===ward&&b.a<=atMinute&&atMinute<breakEnd(b))
  const write=mayPlan()&&!temporary
  function lane(n){
    const list=n?people.filter(p=>p.rn===n.id):open
    const error=n?invalidLoad(list):list.length>0
    return `<section class="lane pad" ${write?`ondragover="event.preventDefault();this.classList.add('target')" ondragleave="this.classList.remove('target')" ondrop="dropCase(event,'${n?.id||''}')"`:''}>
      <div class=row><b>${n?esc(n.n)+(n.relieves?' · covering '+nurseName(n.relieves):''):'Unassigned'}</b><span class="right badge ${error?'warn':''}">${n?laneLoad(list):list.length+' waiting'}</span></div>
      <p>${n?list.length+(list.length===1?' patient':' patients')+' · shift ends '+tm(n.end)+(error?' · Review load':''):'Waiting for an eligible RN'}</p>
      ${list.map(p=>`<button class="caseRow" ${write?`draggable="true" ondragstart="dragCase(event,'${p.id}')" onclick="caseEditor('${p.id}')"`:'disabled'}><span>${esc(p.id)}${p.dedicated?'<small> · 1:1</small>':''}</span><span class="badge right ${p.points>=3?'warn':''}">${p.points} pt</span></button>`).join('')||'<small>No patients</small>'}</section>`
  }
  return `<section class="planbar pad row"><select aria-label="Patient unit" onchange="ward=+this.value;render()">${units(ward)}</select>${timeControls()}
    ${write?`<button class=right onclick="caseEditor()">＋ Admit</button><button class=primary onclick="balance()" ${!team.length||!people.length?'disabled':''}>Balance workload</button>`:temporary?'<small>Break coverage · edit outside this interval</small>':'<small>Read only · switch to Charge Nurse to edit</small>'}</section>
    <div class=metrics>${[['Patients',people.length],['Scheduled / required RNs',team.length+' / '+required(ward,atMinute)],['Unassigned',open.length],['Overloaded RNs',busy.length]].map(([k,v])=>`<section>${k}<b>${v}</b></section>`).join('')}</div>
    <p>${write?'Drag a patient to a nurse or select a patient to edit. ':''}Capacity ${cap()} points per RN${staffingPolicy(ward)?.ratio?' and '+staffingPolicy(ward).ratio+' shared patients':''}. Dedicated care reserves one RN. This simulated plan uses the scheduled roster. It does not confirm bedside presence.</p>
    ${acuityNotice(D,ward,atMinute)}
    ${californiaCoverageNotice(D,ward,atMinute,new Set(team.map(n=>n.id)).size,'projected')}
    <p class=danger role=alert id=careError></p>
    <div class="offers lanes">${lane(null)}${team.map(lane).join('')}</div>`
}
function clinicalCensus(){
  return `<section class=next><div class="row pad"><h2>${D.acu.reduce((n,x,u)=>n+caseCount(u),0)} synthetic patients</h2>${timeControls()}</div>
    ${D.acu.map((_,u)=>{
      const {people}=rosterAt(u,atMinute)
      return `<div class="list row"><b>${U[u]}</b><small>${people.length} patients · ${volume(people)} points · ${people.filter(p=>!p.rn).length} unassigned</small><button class=right onclick="openWard(${u})">View assignments</button></div>`
    }).join('')}</section>`
}
// Clip any existing plan at a new departure. Never silently restore a lost handoff.
function reconcilePlans(){
  for(const [key,list] of Object.entries(D.care||{})){
    const u=Number(key)
    D.care[key]=list.flatMap(p=>{
      if(!p.rn)return [p]
      const segment=D.s.find(x=>x.u===u&&db.staff[x.i].id===p.rn&&x.a<=p.a&&p.a<x.b)
      if(!segment)return [{...p,rn:null}]
      return segment.b>=p.b?[p]:[{...p,b:segment.b},{...p,a:segment.b,rn:null}]
    })
  }
}
function clinicalReview(){
  if(!D.care||![0,1,2,3,5].includes(role))return ''
  return `<section class=next><div class="row pad"><h2>Patient plans · ${tm(atMinute)}</h2><small>Units with saved assessments or assignments</small></div>${Object.keys(D.care).map(key=>{
    const u=Number(key),{team,people}=rosterAt(u,atMinute)
    const unassigned=people.filter(p=>!p.rn).length
    const overloaded=team.filter(n=>invalidLoad(people.filter(p=>p.rn===n.id),u)).length
    return `<div class="row list"><b>${U[u]}</b><span class="badge ${unassigned||overloaded?'warn':''}">${unassigned} unassigned · ${overloaded} overloaded RNs</span><button class="link right" onclick="openWard(${u})">Review plan →</button></div>`
  }).join('')}</section>`
}
