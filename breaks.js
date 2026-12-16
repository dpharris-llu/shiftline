tabs.push('Break management')
navIcons.push('clock')
for(const r of roles)r[2].splice(4,0,16)
let breakUnit=0,breakFilter='All'
const breakRows=(day=D)=>day.breaks||[]
const manageBreaks=()=>role<4
const employee=id=>db.staff.find(p=>p.id===id)
const nurseName=id=>esc(employee(id)?.n||'Unassigned')
const occupied=b=>!['Missed','Canceled'].includes(b.status)
const left=b=>Math.max(0,b.minutes-(b.stop==null?0:b.stop-b.a))
const breakEnd=b=>b.stop??b.b
const intersects=(a,b,c,d)=>a<d&&c<b
function reliefBusy(day,id,a,b){
  return breakRows(day).some(x=>occupied(x)&&x.relief===id&&intersects(a,b,x.a,breakEnd(x)))
}
function coverageError(b,day=D,rows=breakRows(day)){
  const end=breakEnd(b)
  if(!day.s.some(x=>db.staff[x.i].id===b.owner&&x.u===b.u&&x.a<=b.a&&x.b>=end))return 'Original assignment changed'
  if(rows.some(x=>x.id!==b.id&&occupied(x)&&intersects(x.a,breakEnd(x),b.a,end)&&[x.owner,x.relief].includes(b.owner)))return 'Overlapping break or relief duty'
  if(!b.relief)return 'Needs relief'
  if(b.relief===b.owner||credentialIssue(employee(b.relief),b.u,rosterDate(day),end))return 'Ineligible relief nurse'
  if(day.s.some(x=>db.staff[x.i].id===b.relief&&intersects(x.a,x.b,b.a,end)))return 'Relief nurse already scheduled'
  if(rows.some(x=>x.id!==b.id&&occupied(x)&&intersects(x.a,breakEnd(x),b.a,end)&&[x.owner,x.relief].includes(b.relief)))return 'Overlapping relief duty'
  return ''
}
function coverageRoster(day,s=day.s,previewLeave,ignoreLeave){
  let out=s
  for(const b of breakRows(day)){
    if(!occupied(b))continue
    const end=breakEnd(b)
    const source=out.find(x=>x.u===b.u&&db.staff[x.i].id===b.owner&&x.a<=b.a&&x.b>=end)
    if(!source)continue
    out=out.filter(x=>x!==source)
    if(source.a<b.a)out.push({...source,b:b.a})
    if(source.b>end)out.push({...source,a:end})
    if(!coverageError(b,day)&&!s.some(x=>db.staff[x.i].id===b.relief&&intersects(b.a,end,x.a,x.b)))
      out.push({i:db.staff.findIndex(p=>p.id===b.relief),u:b.u,a:b.a,b:end,relieves:b.owner})
  }
  return eligibleRoster(day,withoutAbsences(out,rosterDate(day),previewLeave,ignoreLeave))
}
function reliefAvailability(b,rows=breakRows()){
  return workforceConflict(b.owner,date,b.a,breakEnd(b),true)||calloutConflict(b.owner,date,b.a,breakEnd(b))||
    workforceConflict(b.relief,date,b.a,breakEnd(b))||
    (b.relief&&pendingOffer(b.relief,date,b.a,breakEnd(b))?'Relief nurse has a conflicting staffing offer.':'')||
    reliefWorkIssue(b,rows)
}
function reliefWorkIssue(b,rows){
  if(!b.relief||!workPolicy().enabled)return ''
  const i=db.staff.findIndex(p=>p.id===b.relief)
  if(i<0)return 'Unknown relief nurse.'
  const staged=rows.filter(x=>x.id!==b.id&&x.relief===b.relief&&!breakRows().includes(x)&&occupied(x))
    .map(x=>({i,u:x.u,a:x.a,b:breakEnd(x)}))
  const drafts=new Map([[date,D.s.concat(staged)]])
  const review=workAssessment([{d:date,add:[{i,u:b.u,a:b.a,b:breakEnd(b)}]}],drafts)
  return review.blocks.join(' ')||(review.items.length?'Work-limit exception required. Select another relief nurse.':'')
}
function reliefChoices(b,rows=breakRows()){
  return db.staff.filter(p=>p.skills.includes(b.u)&&p.id!==b.owner&&!reliefAvailability({...b,relief:p.id},rows)&&!coverageError({...b,relief:p.id},D,rows))
    .sort((p,q)=>Number(q.kind==='Float pool')-Number(p.kind==='Float pool'))
}
function newBreak(x,type,a,minutes){
  return {id:uuid(),owner:db.staff[x.i].id,u:x.u,unitId:db.units[x.u].id,type,a,b:a+minutes,minutes,relief:null,status:'Planned',history:[]}
}
function scheduleBreaks(){
  if(!manageBreaks())return
  const draft=[],existing=breakRows()
  for(const i of new Set(D.s.map(x=>x.i))){
    const pieces=D.s.filter(x=>x.i===i).sort((x,y)=>x.a-y.a)
    const tours=[]
    for(const x of pieces){
      if(tours.at(-1)?.at(-1).b===x.a)tours.at(-1).push(x)
      else tours.push([x])
    }
    for(const tour of tours){
      const first=tour[0].a,end=tour.at(-1).b,duration=end-first
      const patterns=[]
      if(duration>=240)patterns.push(['Rest',105,15])
      if(duration>=360)patterns.push(['Meal',240,30])
      if(duration>=480)patterns.push(['Rest',390,15])
      if(duration>=660)patterns.push(['Rest',570,15])
      for(const [type,offset,minutes] of patterns){
        const target=first+offset
        const x=tour.find(y=>y.u!==8&&target>=y.a&&target+minutes<=y.b)
          ||tour.find(y=>y.u!==8&&y.a>=target&&y.b-y.a>=minutes)
        if(!x||x.u!==breakUnit)continue
        const key=db.staff[i].id+'-'+first+'-'+offset
        if(existing.some(b=>b.key===key&&b.status!=='Canceled'))continue
        for(let a=Math.max(x.a,target);a+minutes<=Math.min(target+90,x.b);a+=15){
          const b=newBreak(x,type,a,minutes)
          if(reliefAvailability(b))continue
          const rows=existing.concat(draft)
          if(rows.some(y=>occupied(y)&&y.owner===b.owner&&intersects(y.a,breakEnd(y),a,b.b)))continue
          if(draft.some(y=>y.a===a)&&a+minutes+15<=Math.min(target+90,x.b))continue
          b.key=key
          b.relief=reliefChoices(b,rows)[0]?.id||null
          draft.push(b)
          break
        }
      }
    }
  }
  if(!draft.length)return showBlock('There are no additional eligible slots. Use Add break for custom intervals.')
  modal('Review break plan',`<p>${U[breakUnit]} · ${pretty(date)} · ${draft.length} proposed · ${draft.filter(x=>!x.relief).length} without relief</p>
    <p>Only proposed slots shown here will be saved. Relief assignments use unscheduled qualified nurses and require confirmation at handoff.</p>
    ${draft.map(b=>`<div class=list><b>${tm(b.a)} · ${b.type} · ${nurseName(b.owner)}</b><p>Relief · ${nurseName(b.relief)}</p></div>`).join('')}`,()=>{
      D.breaks??=[]
      D.breaks.push(...draft)
      persist(db.units[breakUnit].name+' · Planned '+draft.length+' breaks')
    },'Save plan')
}
function logBreak(b,action,reason=''){
  b.history.push({actor:identity(role),at:new Date().toISOString(),action,reason})
  persist(employee(b.owner).n+' · '+b.type+' · '+action+' '+tm(b.a)+(reason?' · '+reason:''))
}
function editBreak(id){
  if(!manageBreaks())return
  const old=breakRows().find(x=>x.id===id)
  if(old&&old.status!=='Planned')return
  const slots=D.s.filter(x=>x.u===breakUnit)
  const index=Math.max(0,slots.findIndex(x=>db.staff[x.i].id===old?.owner&&x.a<=old.a&&old.b<=x.b))
  if(!slots.length)return showBlock('No scheduled nurses on this unit.')
  const a=old?.a??Math.min(slots[index].a+120,slots[index].b-15)
  modal(old?'Edit break':'Add break',sel('Assignment','shift',slots.map((x,j)=>opt(j,db.staff[x.i].n+' · '+tm(x.a)+'–'+tm(x.b),index)).join(''))+
    sel('Break type','kind',['Rest','Meal'].map(k=>opt(k,k,old?.type)).join(''))+
    time('Starts','a',Math.max(420,a))+`<label>Duration in minutes<input type=number name=duration required min=1 max=120 value="${old?.minutes||15}"></label>
    <label>Relief RN<select name=relief></select></label><p>Only qualified nurses free throughout the interval are listed. Unassigned breaks reduce projected coverage.</p>`,v=>{
    const b=build()
    if(old?.parent&&(b.owner!==old.owner||b.minutes!==old.minutes||b.type!==old.type||b.a<breakRows().find(x=>x.id===old.parent).stop))return 'Preserve the nurse, duration and type and start after the interruption.'
    b.relief=v.relief||null
    const err=reliefAvailability(b)||coverageError(b)
    if(err&&err!=='Needs relief')return err
    if(old)Object.assign(old,b)
    else {D.breaks??=[];D.breaks.push(b)}
    logBreak(b,'Scheduled')
  },'Save break')
  const form=$('form').elements
  function build(){
    const x=slots[+form.shift.value]
    return {...newBreak(x,form.kind.value,min(form.a.value),+form.duration.value),...(old?{id:old.id,history:old.history}:{})}
  }
  function refresh(){
    const b=build()
    form.relief.innerHTML=opt('','Needs relief',old?.relief)+reliefChoices(b).map(p=>opt(p.id,p.n+' · '+p.kind,old?.relief)).join('')
  }
  for(const k of ['shift','kind','a','duration'])form[k].onchange=refresh
  refresh()
}
function breakAction(id,action){
  const b=breakRows().find(x=>x.id===id)
  if(!b||!manageBreaks())return
  const header=`<p>${nurseName(b.owner)} · ${b.type} · ${tm(b.a)}–${tm(b.b)}<br>Relief · ${nurseName(b.relief)}</p>`
  if(action==='Resume'&&b.status==='Interrupted'){
    if(hasContinuation(b))return
    return modal('Plan remaining minutes',header+time('Resume at','a',Math.min(1859,b.stop+15))+`<p>${left(b)} minutes remaining. Review relief before starting.</p>`,v=>{
      const a=min(v.a)
      if(a<b.stop)return 'Resume after the interruption.'
      const next={...b,id:uuid(),a,b:a+left(b),minutes:left(b),stop:null,status:'Planned',parent:b.id,history:[],relief:null}
      delete next.key
      const err=reliefAvailability(next)||coverageError(next)
      if(err!=='Needs relief')return err
      next.relief=reliefChoices(next)[0]?.id||null
      D.breaks.push(next);logBreak(next,'Remaining minutes scheduled')
    },'Schedule remainder')
  }
  if(action==='Start'&&b.status==='Planned'){
    return modal('Confirm relief handoff',header+`<p>${reliefAvailability(b)||coverageError(b)||'Starting at the planned time. Edit the slot first if the start changed.'}</p><label><input required type=checkbox> Relief RN has accepted the patient handoff.</label>`,()=>{
      const err=reliefAvailability(b)||coverageError(b)
      if(err)return err
      if(breakRows().some(x=>x.status==='Active'&&[x.owner,x.relief].some(n=>n===b.owner||n===b.relief)))return 'Complete the previous handback first.'
      const check=rosterAt(b.u,b.a)
      if(invalidLoad(check.people.filter(p=>p.rn===b.relief),b.u))return 'Review the relief workload before starting.'
      b.status='Active';logBreak(b,'Handoff confirmed')
    },'Start break')
  }
  const returning=['Interrupt','Complete'].includes(action)
  if(returning?b.status!=='Active':b.status!=='Planned'||!['Missed','Cancel'].includes(action))return
  modal(action+' · '+b.type,header+
    (returning?time('Handback time','end',action==='Interrupt'?b.a+Math.max(1,Math.floor(b.minutes/2)):b.b)+'<label><input type=checkbox required> Patient responsibility returned to the original RN.</label>':'')+
    (action==='Complete'?'':'<label>Reason (synthetic only)<input required name=note maxlength=120></label>'),v=>{
    if(action!=='Complete'&&!v.note.trim())return 'Enter a reason.'
    if(returning){
      const stop=timeEnd(v.end)
      if(stop<=b.a||stop>1860)return 'Use a later handback time in this staffing day.'
      if(action==='Interrupt'&&stop>=b.b)return 'Use Complete for a full break.'
      if(action==='Complete'&&stop<b.b)return 'Use Interrupt to record a short break.'
      const error=coverageError({...b,stop})
      if(error)return error
      b.stop=stop
    }
    b.status={Complete:'Completed',Interrupt:'Interrupted',Cancel:'Canceled',Missed:'Missed'}[action]
    logBreak(b,b.status,v.note)
  },'Confirm')
}
function hasContinuation(b){
  return breakRows().some(x=>x.parent===b.id&&x.status!=='Canceled')
}
function breakIssue(b){
  if(b.status==='Missed')return 'Missed · review needed'
  if(b.status==='Interrupted'&&!hasContinuation(b))return left(b)+' minutes remaining'
  if(occupied(b))return (b.status==='Planned'?reliefAvailability(b):'')||coverageError(b)
  return ''
}
function myBreaks(){
  return breakRows().filter(b=>role!==4||[b.owner,b.relief].includes(db.staff[selfId].id))
}
function breakNotice(){
  const rows=myBreaks(),issues=rows.filter(breakIssue)
  return `<section class="planbar pad row"><b>Breaks & meals</b><small>${rows.length} records · ${rows.filter(b=>b.status==='Active').length} awaiting handback</small>
   <span class="badge ${issues.length?'warn':''}">${issues.length} to review</span>
   <button class="right link" onclick="breakFilter='All';go(16)">Break management →</button></section>`
}
function breaksBoard(){
  const mineOnly=role===4,all=myBreaks().filter(b=>mineOnly||b.u===breakUnit)
  const rows=all.filter(b=>breakFilter==='All'||breakFilter===b.status||breakFilter===b.type||breakFilter==='Review'&&breakIssue(b)).sort((a,b)=>a.a-b.a)
  const stats=[['Meals',all.filter(b=>b.type==='Meal'&&occupied(b)).length],['Awaiting handback',all.filter(b=>b.status==='Active').length],['Missed',all.filter(b=>b.status==='Missed').length],['To review',all.filter(breakIssue).length]]
  return `<section class="planbar pad row">${mineOnly?'My breaks and relief duties':`<select aria-label="Break unit" onchange="breakUnit=+this.value;render()">${units(breakUnit)}</select>`}
    <select aria-label="Break filter" onchange="breakFilter=this.value;render()">${['All','Review','Meal','Rest','Planned','Active','Completed','Interrupted','Missed','Canceled'].map(k=>opt(k,k,breakFilter)).join('')}</select>
    ${manageBreaks()?'<button class=right onclick="editBreak()">＋ Add break</button><button class=primary onclick="scheduleBreaks()">Generate plan</button>':''}</section>
    <div class=metrics>${stats.map(([k,v])=>`<section>${k}<b>${v}</b></section>`).join('')}</div>
    <p>Projected coverage uses the planned end until a handback is recorded. An active break still needs confirmation. Time clock punches are separate.</p>
    <details class="pad soft"><summary>Illustrative break rules</summary><p>Continuous tours of 4, 8 and 11 hours add 15-minute rests at 105, 390 and 570 minutes. Tours of 6 hours add a 30-minute meal at 240 minutes. The planner staggers slots by up to 90 minutes. Review missed windows manually. These examples do not establish labor compliance.</p></details>
    <section class=next>${rows.map(b=>{
      const btn=label=>`<button onclick="breakAction('${b.id}','${label}')">${label}</button>`
      const issue=breakIssue(b)
      return `<div class=list><div class=row><b>${tm(b.a)} – ${tm(b.b)}</b> ${b.type} · ${nurseName(b.owner)} <span class="right badge ${issue?'warn':''}">${b.status}</span></div>
      <p>${U[b.u]} · Relief RN · ${nurseName(b.relief)} ${b.stop?' · Returned '+tm(b.stop)+' ('+(b.stop-b.a)+' min)':''} ${b.parent?' · Follow-up':''}</p>
      ${issue?`<p class=shortage>${issue}</p>`:''}
      ${manageBreaks()?`<div class=row>${b.status==='Planned'?`<button onclick="editBreak('${b.id}')">Edit</button>`+btn('Start')+btn('Missed')+btn('Cancel'):b.status==='Active'?btn('Complete')+btn('Interrupt'):b.status==='Interrupted'&&!hasContinuation(b)?btn('Resume'):''}</div>`:''}
      ${b.history.length?`<details><summary>History</summary>${b.history.map(e=>`<p>${esc(e.action)} · ${esc(e.actor)} · ${new Date(e.at).toLocaleString()} ${esc(e.reason)}</p>`).join('')}</details>`:''}</div>`
    }).join('')||'<p class=pad>No matching breaks. Choose another filter or ask a unit lead to generate a plan.</p>'}</section>`
}
function breakDuty(day,x){
  return breakRows(day).some(b=>occupied(b)&&b.owner===db.staff[x.i].id&&intersects(b.a,breakEnd(b),x.a,x.b))
}
function showBlock(message){
  modal('Break management','<p>'+esc(message)+'</p>',()=>{dlg.close()},'Close')
}
