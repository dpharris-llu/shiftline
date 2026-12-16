// Daily roster views and edits use an injected state accessor and planning services.
function createDailySchedule({
  getState,showSchedule,U,esc,tm,min,css,dot,opt,staff,units,person,caseCount,demand,coverageRoster,
  modal,sel,time,timeEnd,presetSelect,showBlock,go,dlg,$,persist,credentialIssue,workforceConflict,
  calloutConflict,breakDuty,reliefBusy,pendingOffer,workAssessment,assessShift,validateWork,
  workFields,workApproval,workSummary,omitRotation,pad,
  protectedStaffingMinimum,staffingReviewTicks,sourceSafeguardIssue,adjustedRequirement,demandAdjustmentTicks,baselinePoints,higherAcuityAt
}){
  const amount=g=>g.reduce((n,x)=>n+(x.b-x.a)*x.n,0)
  function rawRequired(u,t,day=getState().D){if(day.care?.[u])return demand(day,u,t);let [c,h,f,end]=day.acu[u];return Math.max(f,Math.ceil((c*baselinePoints(false)+(higherAcuityAt(u,t,end)?h*(baselinePoints(true)-baselinePoints(false)):0))/(getState().db.points||4)))}
  function required(u,t,day=getState().D){return adjustedRequirement(day,u,t,protectedStaffingMinimum(day,u,t,rawRequired(u,t,day)))}
  function count(u,t,s,day=getState().D){return coverageRoster(day,s??day.s).filter(x=>x.u===u&&x.a<=t&&t<x.b).length}
  function gaps(u,s,day=getState().D,previewLeave,ignoreLeave){
    s=coverageRoster(day,s??day.s,previewLeave,ignoreLeave)
    const change=day.acu[u][3]
    const delta=new Map([420,1860,change,...staffingReviewTicks(day,u),...demandAdjustmentTicks(day,u)].map(t=>[t,0]))
    for(const p of day.care?.[u]||[]){delta.set(p.a,0);delta.set(p.b,0)}
    for(const x of s)if(x.u===u){
      delta.set(x.a,(delta.get(x.a)||0)+1)
      delta.set(x.b,(delta.get(x.b)||0)-1)
    }
    const times=[...delta.keys()].sort((a,b)=>a-b),out=[]
    let active=0
    for(let i=0;i<times.length-1;i++){
      const a=times[i],b=times[i+1]
      active+=delta.get(a)
      const n=required(u,a,day)-active
      if(n<=0)continue
      const p=out.at(-1)
      if(p&&p.b===a&&p.n===n)p.b=b
      else out.push({u,a,b,n})
    }
    return out
  }

  function overview(){
    const {D,role}=getState()
    return '<section><h2 class=pad>Projected shortages by unit</h2>'+D.acu.map((_,u)=>{
      let g=gaps(u)
      return `<div class="list row"><b>${U[u]}</b><span>${g.map(x=>tm(x.a)+'–'+tm(x.b)+' · '+x.n+' RN short').join(' / ')||'RN headcount met all shift'}</span><b class=right>${amount(g)} RN-min short</b>${role===3?`<button onclick="tab=0;unit=${u};render()">Review unit</button>`:''}</div>`
    }).join('')+'</section>'
  }
  function mySchedule(){
    const {D,selfId,db,date}=getState()
    let shifts=D.s.filter(x=>x.i===selfId).sort((a,b)=>a.a-b.a)
    return `<section style="margin-top:20px"><div class=pad>${person(selfId)}</div>${shifts.map(x=>`<div class="list row">${dot(x.u)}<b>${U[x.u]}</b>${workforceConflict(db.staff[selfId].id,date,x.a,x.b,true)?'<small class="badge warn">Approved leave overlaps</small>':''}${calloutConflict(db.staff[selfId].id,date,x.a,x.b)?'<small class="badge warn">Call-out overlaps</small>':''}<span class=right>${tm(x.a)} – ${tm(x.b)}</span></div>`).join('')||'<p class=pad>No shifts scheduled</p>'}</section>`
  }

  function cards(){const {D,atMinute}=getState();return '<div class=cards>'+D.acu.map(([c,h],u)=>{let g=gaps(u),m=amount(g);return `<button class=card style="${css(u)}" onclick="acu(${u})"><div class=row><span>${dot(u)}${U[u]}</span><span class="right badge ${m?'warn':''}">${m?m+' RN-min short':'RN headcount met'}</span></div><div style="margin-top:12px"><b>${caseCount(u)}</b> <small>patients at ${tm(atMinute)} &nbsp; · &nbsp; ${required(u,420)} → ${required(u,1859)} RNs needed</small></div><div class=strip>${Array.from({length:96},(_,i)=>`<i title="${tm(420+i*15)}" class="${g.some(x=>x.a<435+i*15&&x.b>420+i*15)?'short':''}"></i>`).join('')}</div><div class=row><small>07:00</small><small class=right>07:00 +1</small></div></button>`}).join('')+'</div>'}
  function pos(x){return `left:${(x.a-420)/14.4}%;width:${(x.b-x.a)/14.4}%;`}
  function schedule(){const {D,db,unit}=getState();let g=D.acu.flatMap((_,u)=>unit<0||unit===u?gaps(u):[])
  return `<section><div class="row pad"><h2>Shift timeline</h2><select aria-label="Filter unit" onchange="unit=+this.value;render()">${opt(-1,'All units',unit)+units(unit)}</select><small class=right>Scheduled shifts · Select a shift to edit</small></div><div class=scroll><div class=grid><div class=axis>Registered nurse<div>${Array.from({length:13},(_,i)=>'<span>'+pad((7+i*2)%24)+'</span>').join('')}</div><span class=right>Hours</span></div>${g.map(x=>`<div class="line soft"><button class="link danger" onclick="edit(-1,${x.u},${x.a},${x.b})">＋ Fill ${U[x.u]} gap</button><div class=track><button title="${tm(x.a)}–${tm(x.b)}" class="bar gap ${x.b-x.a<90?'tight':''}" style="${pos(x)}" onclick="edit(-1,${x.u},${x.a},${x.b})">${x.b-x.a<90?'+':x.n+' RN needed · '+tm(x.a)+' – '+tm(x.b)}</button></div><b class="right danger">${x.b-x.a}m</b></div>`).join('')}${db.staff.map((p,i)=>{let a=D.s.filter(x=>x.i===i);if(unit<0&&!a.length)return '';if(unit>=0&&!a.some(x=>x.u===unit))return '';return `<div class=line>${person(i)}<div class=track>${a.length?a.map(x=>`<button class="bar ${x.b-x.a<70?'tight':''}" style="${css(x.u)};${pos(x)}" title="${U[x.u]} · ${tm(x.a)}–${tm(x.b)}${workforceConflict(p.id,date,x.a,x.b,true)?' · Approved leave overlaps':''}" onclick="edit(${D.s.indexOf(x)})">${x.b-x.a<70?'·':U[x.u]+'　'+tm(x.a)+' – '+tm(x.b)}</button>`).join(''):`<button class=link onclick="edit(-1,0,420,1140,${i})">＋ Available</button>`}</div><b class=right>${+(a.reduce((n,x)=>n+x.b-x.a,0)/60).toFixed(2)}</b></div>`}).join('')}</div></div></section>`}

  function edit(k=-1,u=Math.max(0,getState().unit),a=420,b=1140,i=-1){
  const {D,db,date}=getState()
  let old=D.s[k];if(old)({u,a,b,i}=old)
  if(old?.caseId)return modal('Staffing request', '<p>This segment belongs to a staffing handoff. Review its history in the inbox.</p>',()=>{dlg.close();go(15)},'Open inbox')
  if(old&&D.s.some(x=>(x===old||old.group&&x.group===old.group)&&breakDuty(D,x)))return showBlock('Resolve breaks and handbacks before changing this shift.')
  if(old?.group){
    const group=D.s.filter(x=>x.group===old.group).sort((a,b)=>a.a-b.a)
    const original=old.original
    const evaluate=()=>workAssessment([{d:date,remove:group,add:[original]}])
    return modal('Float itinerary',group.map(x=>`<p>${U[x.u]} · ${tm(x.a)} – ${tm(x.b)}</p>`).join('')+
      '<p>Canceling restores the original shift and recalculates both units.</p>'+workFields(evaluate()),v=>{
      const review=evaluate(),issue=validateWork(review,v.workReason)
      if(issue)return issue
      if(review.items.length)original.workApproval=workApproval(review,v.workReason)
      D.s=D.s.filter(x=>x.group!==old.group)
      D.s.push(original)
      persist('Float canceled',true)
    },'Cancel float')
  }
  if(i<0)i=db.staff.findIndex((p,j)=>!credentialIssue(p,u,date,b)&&!workforceConflict(p.id,date,a,b)&&!reliefBusy(D,p.id,a,b)&&!pendingOffer(p.id,date,a,b)&&!D.s.some(x=>x.i===j&&a<x.b&&b>x.a))
  modal(old?'Edit assignment':'Add assignment',sel('Nurse','i',staff(i))+sel('Unit','u',units(u))+`${presetSelect}<p>07:00 to 07:00 next day. Times before 07:00 fall on the following date.</p><div class=pair>${time('Start','a',a)+time('End','b',b)}</div><p>Adjust either time for a partial pickup. Unfilled minutes stay on the timeline.</p><div id=shiftWorkReview></div>`,v=>{
  let i=+v.i,u=+v.u,a=min(v.a),b=timeEnd(v.b)
  if(!(a>=420&&a<b&&b<=1860))return 'End must follow start.'
  const issue=credentialIssue(db.staff[i],u,date,b);if(issue)return issue
  const availability=workforceConflict(db.staff[i].id,date,a,b);if(availability)return availability
  if(reliefBusy(D,db.staff[i].id,a,b))return "Overlapping relief duty."
  if(pendingOffer(db.staff[i].id,date,a,b))return "Conflicting staffing offer."
  if(D.s.some((x,j)=>j!==k&&x.i===i&&a<x.b&&b>x.a))return 'Overlapping assignment. Edit the existing shift or use Float nurse.'
  const row={i,u,a,b}
  const review=assessShift(date,row,old),workError=validateWork(review,v.workReason)
  if(workError)return workError
  if(review.items.length)row.workApproval=workApproval(review,v.workReason)
  omitRotation(D,old)
  D.s[old?k:D.s.length]=row;showSchedule();persist(db.staff[i].n+' · '+U[u]+' '+tm(a)+'–'+tm(b),true)},'Save shift',old?`<button type=button class=danger onclick="dailySchedule.removeShift(${k})">Remove shift</button>`:'')
    const form=$('form').elements
    function preview(){
      const row={i:+form.i.value,u:+form.u.value,a:min(form.a.value),b:timeEnd(form.b.value)}
      $('#shiftWorkReview').innerHTML=row.a<row.b?workFields(assessShift(date,row,old)):''
    }
    for(const field of [form.i,form.u,form.a,form.b])field.onchange=preview
    const pattern=$('form').querySelector('select[onchange]')
    pattern?.addEventListener('change',preview)
    preview()
  }
  function floatForm(){
  const {D,db,date}=getState()
  let opts=D.s.map((x,k)=>!x.group&&!x.caseId&&db.staff[x.i].skills.length>1?opt(k,db.staff[x.i].n+' · '+U[x.u]+' '+tm(x.a)+'–'+tm(x.b),0):'').join('')
  function plan(v){let x=D.s[v.k];if(!x)return 'No eligible assignments.'
  let u=+v.u,a=min(v.a),b=timeEnd(v.b),end=timeEnd(v.end)
  const issue=credentialIssue(db.staff[x.i],u,date,end);if(issue)return issue
  if(u===x.u)return 'Choose another qualified unit.'
  if(a<=x.a||b<=a||b>=end||end>x.b)return 'Departure, arrival and end must be in order within the current shift.'
  const back=end<x.b?end+b-a:end
  if(back>x.b)return 'Allow enough time for return travel.'
  const availability=workforceConflict(db.staff[x.i].id,date,a,back);if(availability)return availability
  if(pendingOffer(db.staff[x.i].id,date,a,back))return 'Conflicting staffing offer.'
  if(breakDuty(D,x))return 'Resolve planned breaks and handbacks before floating.'
  let group=Date.now(),pieces=[[x.u,x.a,a],[8,a,b],[u,b,end]]
  if(back>end){pieces.push([8,end,back]);if(back<x.b)pieces.push([x.u,back,x.b])}
  let s=D.s.filter(y=>y!==x).concat(pieces.map(([u,a,b])=>({u,a,b,i:x.i,group,original:x})))
  const check=workAssessment([{d:date,remove:[x],add:s.filter(y=>y.original===x)}])
  return {s,x,u,check,depart:a,back}}
  modal('Float nurse',sel('Current assignment','k',opts)+sel('Receiving unit','u',units(1))+`<div class=pair>${time('Depart','a',660)+time('Arrive','b',675)}</div>${time('End at destination','end',1140)}<p>Earlier end times include equal travel time back. Transit counts toward hours only.</p><div id=impact></div><label><input type=checkbox required> Both units approve the simulated handoff</label>`,v=>{
  let r=plan(v);if(typeof r==='string')return r
  const workError=validateWork(r.check)
  if(workError)return workError
  const safeguard=sourceSafeguardIssue(D,r.x.u,r.depart,r.back,r.s)
  if(safeguard)return safeguard
  if(amount(gaps(r.x.u,r.s))>amount(gaps(r.x.u)))return 'Release blocked. Add replacement coverage on the sending unit first.'
  omitRotation(D,r.x)
  D.s=r.s;showSchedule();persist(db.staff[r.x.i].n+' floated to '+U[r.u])},'Confirm float')
  let update=()=>{let r=plan(Object.fromEntries(new FormData($('form'))));$('#impact').innerHTML=typeof r==='string'?r:[r.x.u,r.u].map(u=>`<p>${U[u]} shortage &nbsp; <b>${amount(gaps(u))} → ${amount(gaps(u,r.s))} RN-min</b></p>`).join('')+workSummary(r.check)}
  $('#fields').oninput=update;dlg.onclose=()=>{$('#fields').oninput=null;dlg.onclose=null};update()}

  function removeShift(k){
    const {D}=getState()
    omitRotation(D,D.s[k])
    D.s.splice(k,1)
    persist('Shift removed')
  }

  return {rawRequired,required,count,gaps,amount,overview,mySchedule,cards,schedule,edit,floatForm,removeShift}
}
