const rotationDays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const rotations=()=>db.rotations||[]
const recurringAvailability=()=>db.recurringAvailability||[]
const mayPlanRotations=()=>[0,1].includes(role)

function recurrenceMatches(rule,d){
  if(d<rule.anchor||rule.until&&d>rule.until)return false
  const offset=(Date.parse(d)-Date.parse(rule.anchor))/86400000
  return Math.floor(offset/7)%rule.cycle===rule.week-1&&rule.days.includes(offset%7)
}

function omitRotation(day,segment){
  if(!segment?.rotationId)return
  const omitted=day.rotationOverrides??=[]
  if(!omitted.includes(segment.rotationId))omitted.push(segment.rotationId)
  delete segment.rotationId
}

function rotationLocked(day,x,d,swapSlots){
  if(!tradable(day,x))return true
  const id=db.staff[x.i].id
  return swapSlots.has(x.id)||Boolean(workforceConflict(id,d,x.a,x.b,true)||calloutConflict(id,d,x.a,x.b))||pendingOffer(id,d,x.a,x.b)
}

function rotationPlan(periodDates){
  const unitSlots=new Map(db.units.map((u,i)=>[u.id,i]))
  const staffSlots=new Map(db.staff.map((p,i)=>[p.id,i]))
  const rules=rotations().map(rule=>({...rule,i:staffSlots.get(rule.owner),u:unitSlots.get(rule.unitId)}))
  const swapSlots=new Set(workforce().filter(r=>r.kind==='Swap'&&workforcePending(r)).flatMap(r=>r.slots.map(s=>s.segment)))
  const days=[],today=todayKey(),drafts=new Map()
  for(const d of periodDates){
    if(d<today)continue
    const day=readDay(d)
    const original=day.s.filter(x=>x.rotationId)
    const matches=rules.filter(rule=>recurrenceMatches(rule,d))
    if(!original.length&&!matches.length)continue

    const replaceable=original.filter(x=>!rotationLocked(day,x,d,swapSlots))
    const roster=day.s.filter(x=>!replaceable.includes(x))
    const blocked=[]
    for(const r of matches){
      if(day.rotationOverrides?.includes(r.id)){
        blocked.push({r,issue:'An existing roster change supersedes this occurrence.'})
        continue
      }
      if(roster.some(x=>x.rotationId===r.id))continue
      const {i,u,a,b}=r
      const issue=credentialIssue(db.staff[i],u,d,b)||workforceConflict(r.owner,d,a,b)||
        (reliefBusy(day,r.owner,a,b)?'Reserved for relief.':'')||
        (pendingOffer(r.owner,d,a,b)?'Has an active staffing offer.':'')||
        (roster.some(x=>x.i===i&&intersects(a,b,x.a,x.b))?'Overlaps another assignment.':'')
      if(issue){blocked.push({r,issue});continue}
      const same=replaceable.find(x=>x.rotationId===r.id&&x.i===i&&x.u===u&&x.a===a&&x.b===b)
      const row=same??{i,u,a,b,rotationId:r.id}
      if(!same){
        drafts.set(d,roster)
        const review=workAssessment([{d,add:[row]}],drafts)
        if(review.blocks.length||review.items.length){
          blocked.push({r,issue:review.blocks.join(' ')||'Work-limit exception required. Review this shift individually.'})
          continue
        }
      }
      roster.push(row)
    }
    drafts.set(d,roster)
    const added=roster.filter(x=>!day.s.includes(x))
    const removed=replaceable.filter(x=>!roster.includes(x))
    const units=new Set([...original,...matches].map(x=>x.u))
    const vacancies=[...units].flatMap(u=>gaps(u,roster,day))
    days.push({d,day,roster,added,removed,blocked,vacancies,protectedCount:original.length-replaceable.length})
  }
  return days
}

function shiftDraft(){
  if(!mayPlanRotations()||failed)return
  const before=revision,planningDates=dates(),plan=rotationPlan(planningDates)
  const changed=plan.filter(row=>row.added.length||row.removed.length)
  const total=key=>plan.reduce((n,row)=>n+row[key].length,0)
  const lines=(rows,verb)=>rows.map(x=>
    `<p>${verb} · ${nurseName(db.staff[x.i].id)} · ${U[x.u]} · ${tm(x.a)}–${tm(x.b)}</p>`).join('')
  modal('Review rotation draft',`<p>${pretty(planningDates[0])} – ${pretty(planningDates.at(-1))} · All units</p>
    <p><b>${total('added')} added · ${total('removed')} removed · ${total('blocked')} skipped</b></p>
    <p>Open each date to review changes and remaining vacancies in affected units. Apply the draft to update the planning roster.</p>
    ${plan.map(({d,added,removed,blocked,vacancies,protectedCount})=>
      `<details class=list><summary>${pretty(d)} · ${added.length} added · ${removed.length} removed · ${blocked.length} skipped · ${amount(vacancies)} RN-min short</summary>
      ${lines(added,'Add')}${lines(removed,'Remove')}
      ${protectedCount?`<p>${protectedCount} protected rotation assignments retained.</p>`:''}
      ${blocked.map(({r,issue})=>`<p class=shortage>${nurseName(r.owner)} · ${U[r.u]} · ${tm(r.a)}–${tm(r.b)} · ${esc(issue)}</p>`).join('')}
      ${vacancies.map(g=>`<p>${U[g.u]} · ${tm(g.a)}–${tm(g.b)} · ${g.n} RN short</p>`).join('')||'<p>No projected vacancies in affected units.</p>'}</details>`).join('')||
      '<p>No rotation occurrences in this period.</p>'}`,()=>{
    if(failed||revision!==before||changed.some(({d})=>d<todayKey()))return 'The roster or date changed. Review a fresh draft.'
    for(const {d,day,roster} of changed){
      db.d[d]=day
      day.s=roster
    }
    persist('Rotation draft · '+total('added')+' added · '+total('removed')+' removed',true)
  },'Apply draft')
  $('#submitBtn').disabled=!changed.length
}

function recurringRules(availability){
  if(availability?role!==4:!mayPlanRotations())return
  const rows=availability?recurringAvailability().filter(r=>r.owner===db.staff[selfId].id):rotations()
  const title=availability?'Recurring availability':'Rotation rules'
  modal(title,`<p>${availability?'Unavailable periods block new work. Preferred periods help rank eligible offers.':
    'Add one rule per shift pattern. Apply a six-week draft to schedule matches. Existing manual and sample shifts take priority.'}</p>
    <button type=button class=primary onclick="editRecurringRule(${availability})">Add rule</button>
    ${rows.map(r=>`<div class=list>
      <b>${availability?r.kind:nurseName(r.owner)+' · '+U[db.units.findIndex(u=>u.id===r.unitId)]}</b>
      <p>${r.days.map(d=>rotationDays[d]).join(', ')} · ${tm(r.a)}–${tm(r.b)} · Week ${r.week} of ${r.cycle}</p>
      <p>From ${pretty(r.anchor)}${r.until?' through '+pretty(r.until):''}</p>
      <button type=button onclick="editRecurringRule(${availability},'${r.id}')">Edit rule</button></div>`).join('')||'<p>No rules yet.</p>'}`,
  ()=>dlg.close(),'Done')
}

function editRecurringRule(availability,id){
  if(failed||(availability?role!==4:!mayPlanRotations()))return
  const rows=availability?recurringAvailability():rotations()
  const old=rows.find(r=>r.id===id)
  if(id&&(!old||availability&&old.owner!==db.staff[selfId].id))return
  const ownerIndex=old?db.staff.findIndex(p=>p.id===old.owner):Math.max(0,filterStaff)
  const unitIndex=old?db.units.findIndex(u=>u.id===old.unitId):Math.max(0,filterUnit)
  const subject=availability?sel('Type','kind',availabilityKinds.map(kind=>opt(kind,kind,old?.kind)).join('')):
    sel('Nurse','i',staff(ownerIndex))+sel('Unit','u',units(unitIndex))
  dlg.close()
  modal(old?'Edit recurring rule':'Add recurring rule',subject+
    `<div class=pair><label>Anchor Monday<input required type=date name=anchor value="${old?.anchor??(tab===8?period:monday(date))}"></label>
    <label>Last staffing date (optional)<input type=date name=until value="${old?.until??''}"></label></div>
    <div class=pair><label>Cycle length in weeks<input type=number required min=1 name=cycle value="${old?.cycle??1}"></label>
    <label>Week in cycle<input type=number required min=1 name=week value="${old?.week??1}"></label></div>
    <fieldset><legend>Days in selected week</legend><div class=row>${rotationDays.map((name,d)=>
      `<label><input type=checkbox name=day${d} ${(old?.days??[0]).includes(d)?'checked':''}> ${name}</label>`).join('')}</div></fieldset>
    <div class=pair>${time('Start','a',old?.a??420)+time('End','b',old?.b??1140)}</div>
    <p>Week one begins on the anchor. Times before 07:00 fall on the next morning.</p>`,v=>{
    const a=min(v.a),b=timeEnd(v.b),cycle=+v.cycle,week=+v.week
    const days=rotationDays.map((_,d)=>d).filter(d=>v['day'+d])
    if(!v.anchor||monday(v.anchor)!==v.anchor||v.until&&v.until<v.anchor)return 'Choose a Monday anchor and a last date on or after it.'
    if(!Number.isSafeInteger(cycle)||!Number.isSafeInteger(week)||week<1||week>cycle||!days.length)return 'Choose a week inside the cycle and at least one day.'
    if(!(a>=420&&a<b&&b<=1860))return 'Choose a positive interval inside the staffing day.'
    const owner=db.staff[availability?selfId:+v.i]?.id
    const unitId=db.units[+v.u]?.id
    if(!owner||(!availability&&!unitId)||availability&&!availabilityKinds.includes(v.kind))return 'Choose a valid rule.'
    const r={id:old?.id??uuid(),owner,anchor:v.anchor,cycle,week,days,a,b}
    if(v.until)r.until=v.until
    if(availability)r.kind=v.kind
    else r.unitId=unitId
    const key=availability?'recurringAvailability':'rotations'
    db[key]=old?rows.map(rule=>rule===old?r:rule):rows.concat(r)
    persist((availability?'Recurring availability':'Rotation rule')+' · Saved '+r.id,true)
  },'Save rule',old?`<button type=button class=danger onclick="removeRecurringRule(${availability},'${id}')">Remove rule</button>`:'')
}

function removeRecurringRule(availability,id){
  if(failed||(availability?role!==4:!mayPlanRotations()))return
  const rows=availability?recurringAvailability():rotations()
  const r=rows.find(row=>row.id===id)
  if(!r||availability&&r.owner!==db.staff[selfId].id)return
  dlg.close()
  modal('Remove recurring rule',`<p>${availability?'This preference or unavailability stops applying when saved.':
    'Apply a new draft to remove eligible shifts from this rotation in the selected period.'}</p>`,()=>{
    if(availability)db.recurringAvailability=rows.filter(row=>row!==r)
    else db.rotations=rows.filter(row=>row!==r)
    persist((availability?'Recurring availability':'Rotation rule')+' · Removed '+id,true)
  },'Remove rule')
}
