// Reconcile recorded attendance and simulate a local payroll receiver.
tabs.push('Payroll reconciliation')
navIcons.push('clock')
for(const i of [0,1,3,5])roles[i][2].push(27)

const payrollReviewer=()=>[0,1].includes(role)
const payrollBatches=()=>db.payrollBatches??[]
const payHours=n=>(n/60).toFixed(2)
const travelCostCenter=()=>hospitalPolicy('payroll').travelCenter??db.id+'-TRAVEL'
const staysPayable=r=>!['Meal','Unpaid travel'].includes(r.activity)
const totalMinutes=(rows,field='minutes')=>rows.reduce((total,row)=>total+row[field],0)

function attendanceTours(day,i){
  const person=db.staff[i], events=day.events.filter(e=>e.i===i).sort((a,b)=>a.t-b.t)
  const tours=[], issues=[]
  let tour=null, prior=null, meal=false
  for(const event of events){
    if(!tour){
      if(event.type!=='Clock in'){
        issues.push('Punch without a preceding clock-in at '+tm(event.t))
        continue
      }
      tour={id:event.id,rows:[],elapsed:0,review:Boolean(event.checks?.review)}
      tours.push(tour)
      prior=event
      continue
    }
    if(event.t<=prior.t||!(meal?event.type==='End meal':['Transfer','Start meal','Clock out'].includes(event.type))){
      issues.push('Conflicting punch at '+tm(event.t))
      continue
    }
    const minutes=event.t-prior.t, u=prior.u
    if(u!==8&&!db.units[u])issues.push('Unknown worked unit at '+tm(prior.t))
    const activity=meal?'Meal':u===8?'Travel':'Direct'
    tour.rows.push({a:prior.t,b:event.t,minutes,activity,u,source:[prior.id,event.id]})
    tour.elapsed+=minutes
    meal=event.type==='Start meal'
    prior=event
    if(event.type==='Clock out'){
      tour.closed=true
      tour=null
    }
  }
  if(tour)issues.push('Missing clock-out')
  const scheduled=day.s.filter(x=>x.i===i)
  const planned=totalMinutes(scheduled.map(x=>({minutes:x.b-x.a})))
  if(!tours.length&&planned)issues.push('Scheduled time has no punches')
  return {person,tours,issues,planned,open:tour?{last:prior,meal}:null}
}

function payrollLedger(day,i){
  const ledger=attendanceTours(day,i)
  const rows=ledger.tours.flatMap(t=>t.rows)
  const issues=ledger.issues
  const policy=hospitalPolicy('payroll')
  for(const r of rows){
    if(r.activity==='Travel'&&!policy.paidTravel)r.activity='Unpaid travel'
    if(r.activity==='Meal'&&policy.meal!=='unpaid'){
      const relief=breakRows(day).some(b=>b.owner===ledger.person.id&&b.type==='Meal'&&b.u===r.u&&b.relief&&
        b.a<=r.a&&b.stop>=r.b&&['Completed','Interrupted'].includes(b.status))
      if(policy.meal==='paid')r.activity='Paid meal'
      else if(!relief)r.activity='Meal review'
    }
  }
  const direct=totalMinutes(rows.filter(r=>r.activity==='Direct'))
  const paid=totalMinutes(rows.filter(staysPayable))
  const elapsed=totalMinutes(rows)
  const warnings=[]
  if(ledger.tours.some(t=>t.review))warnings.push('Clock-in was marked for review')
  if(rows.some(r=>r.activity==='Meal review'))warnings.push('Meal relief is unverified. The interval stays payable under the demo policy.')
  if(breakRows(day).some(b=>b.owner===ledger.person.id&&b.status==='Missed'))warnings.push('Missed relief recorded')
  if(elapsed!==ledger.planned)warnings.push('Recorded elapsed time differs from scheduled time')
  return {...ledger,issues,rows,direct,paid,elapsed,warnings}
}

function payableLines(ledger,d=date){
  const lines=[], i=db.staff.indexOf(ledger.person)
  let weekMinutes=0
  for(let prior=weekStartDay(d);prior<d;prior=plus(prior,1)){
    const earlier=payrollLedger(readDay(prior),i)
    weekMinutes+=totalMinutes(earlier.tours.filter(t=>t.closed).flatMap(t=>t.rows.filter(staysPayable)))
  }
  for(const tour of ledger.tours){
    const groups=new Map()
    for(const row of tour.rows){
      if(!staysPayable(row))continue
      const workedUnit=row.u===8?'TRANSIT':db.units[row.u]?.id
      const costCenter=row.u===8?travelCostCenter():db.units[row.u]?.costCenter.trim()
      const code=row.activity==='Travel'?'TRAVEL':row.activity==='Meal review'?'MEAL_REVIEW':row.activity==='Paid meal'?'PAID_MEAL':'BASE'
      add(code,row.a,row.b,false)
      const premiumStart=row.a+Math.max(0,payrollThreshold()-weekMinutes)
      if(payrollPremium()>0&&premiumStart<row.b)add('OT_PREMIUM',premiumStart,row.b,true)
      weekMinutes+=row.minutes

      function add(earning,a,b,premium){
        const key=[tour.id,workedUnit,earning].join(':')
        if(!groups.has(key))groups.set(key,{key,tourId:tour.id,workedUnit,costCenter:costCenter??'',
          code:earning,minutes:0,premiumMinutes:0,segments:[]})
        const line=groups.get(key)
        line[premium?'premiumMinutes':'minutes']+=b-a
        line.segments.push({a,b,source:row.source})
      }
    }
    lines.push(...groups.values())
  }
  return lines
}

const latestPayAttempt=line=>line.attempts.at(-1)
const payrollStatus=line=>latestPayAttempt(line).state
const payrollExportKey=(line,attempt)=>line.key+':'+attempt.rev
const payrollEvent=(costCenter,rev,state,reason)=>({costCenter,rev,state,reason,actor:identity(role),at:new Date().toISOString()})

function addMissingClockOut(i){
  if(!payrollReviewer()||failed)return
  const day=D, d=date, ledger=payrollLedger(day,i)
  if(!ledger.open||ledger.open.meal||ledger.issues.length!==1)return
  const last=ledger.open.last
  modal('Record missing clock-out',time('Clock-out time','end',Math.min(1860,last.t+60))+
    '<label>Correction reason<input name=reason required maxlength=150></label>',v=>{
    const t=timeEnd(v.end), reason=v.reason.trim()
    if(D!==day||date!==d||!reason||!(last.t<t&&t<=1860))return 'Enter a reason and a later time in this staffing day.'
    const current=payrollLedger(day,i)
    if(current.open?.last!==last||current.open.meal||current.issues.length!==1)return 'The attendance record changed. Review it again.'
    day.events.push({i,u:last.u,t,type:'Clock out',correction:{reason,actor:identity(role),at:new Date().toISOString()}})
    persist('Recorded missing clock-out · '+ledger.person.id,true)
  },'Save missing clock-out')
}

function payrollApprove(i){
  if(!payrollReviewer()||failed)return
  modal('Approve worked time','<label>Reconciliation note<input name=reason required maxlength=180></label>',v=>{
    const ledger=payrollLedger(D,i)
    if(ledger.issues.length)return ledger.issues.join('. ')
    if(payrollBatches().some(b=>b.employeeId===ledger.person.id&&b.d>date&&weekStartDay(b.d)===weekStartDay(date)))
      return 'Later payroll has already been approved for this week. Review it before adding earlier time.'
    const reason=v.reason.trim()
    if(!reason)return 'Enter a reconciliation note.'
    const exported=new Set(payrollBatches().filter(b=>b.d===date&&b.employeeId===ledger.person.id).flatMap(b=>b.lines.map(l=>l.tourId)))
    const pending=payableLines(ledger).filter(l=>!exported.has(l.tourId))
    if(!pending.length)return 'There are no additional closed tours to approve.'
    const lines=pending.map(({costCenter,...line})=>({...line,attempts:[payrollEvent(costCenter,1,costCenter?'Pending':'Rejected',
      costCenter?reason:'Cost center is unmapped. '+reason)]}))
    db.payrollBatches??=[]
    db.payrollBatches.push({id:uuid(),d:date,employeeId:ledger.person.id,
      homeUnitId:db.units[ledger.person.skills[0]].id,profile:ledger.person.kind,policy:'demo-base-v1',policyRevision:db.hospitalPolicy?.revision??0,
      premiumPercent:hospitalPolicy('payroll').premiumPercent,rate:payrollRate(ledger.person.kind),
      planned:ledger.planned,lines})
    persist('Approved synthetic payroll batch',true)
  },'Approve batch')
}

function payrollRespond(batchId,key,accept){
  const batch=payrollBatches().find(b=>b.id===batchId)
  const line=batch?.lines.find(l=>l.key===key)
  if(!payrollReviewer()||failed||!line||payrollStatus(line)!=='Pending')return
  const apply=reason=>{
    const last=latestPayAttempt(line)
    line.attempts.push(payrollEvent(last.costCenter,last.rev,accept?'Accepted':'Rejected',reason))
    persist(accept?'Synthetic payroll line accepted':'Synthetic payroll line rejected',true)
  }
  if(accept)apply('Simulated receiver acknowledgment')
  else modal('Reject export line','<label>Rejection reason<input name=reason required maxlength=180></label>',v=>{
    if(!v.reason.trim())return 'Enter a rejection reason.'
    apply(v.reason.trim())
  },'Reject line')
}

function payrollRetry(batchId,key){
  const line=payrollBatches().find(b=>b.id===batchId)?.lines.find(l=>l.key===key)
  if(!payrollReviewer()||failed||!line||payrollStatus(line)!=='Rejected')return
  const last=latestPayAttempt(line)
  const centers=[...new Set([...db.units.map(u=>u.costCenter.trim()),travelCostCenter()].filter(Boolean))]
  modal('Correct rejected line',sel('Paying cost center','center',centers.map(c=>opt(c,c,last.costCenter)).join(''))+
    '<label>Correction reason<input name=reason required maxlength=180></label>',v=>{
    if(!v.reason.trim()||!centers.includes(v.center))return 'Select a valid cost center and enter a reason.'
    line.attempts.push(payrollEvent(v.center,last.rev+1,'Pending',v.reason.trim()))
    persist('Corrected rejected payroll line',true)
  },'Queue corrected line')
}

function correctAcceptedPayroll(batchId,key){
  const batch=payrollBatches().find(b=>b.id===batchId)
  const line=batch?.lines.find(l=>l.key===key)
  if(!payrollReviewer()||failed||!line||Math.max(line.minutes,line.premiumMinutes)<=0||payrollStatus(line)!=='Accepted'||
    payrollBatches().some(b=>b.corrects===payrollExportKey(line,latestPayAttempt(line))))return
  const original=latestPayAttempt(line)
  const centers=[...new Set([...db.units.map(u=>u.costCenter.trim()),travelCostCenter()].filter(Boolean))]
    .filter(c=>c!==original.costCenter)
  modal('Reallocate accepted time',sel('New paying cost center','center',centers.map(c=>opt(c,c)).join(''))+
    '<label>Correction reason<input name=reason required maxlength=180></label>',v=>{
    if(!v.reason.trim()||!centers.includes(v.center))return 'Select a new cost center and enter a reason.'
    const id=uuid()
    const makeLine=(kind,sign,center)=>({...structuredClone(line),key:id+':'+kind,minutes:sign*line.minutes,
      premiumMinutes:sign*line.premiumMinutes,
      attempts:[payrollEvent(center,1,'Pending',v.reason.trim())]})
    db.payrollBatches.push({...batch,id,corrects:payrollExportKey(line,original),
      lines:[makeLine('reversal',-1,original.costCenter),makeLine('replacement',1,v.center)]})
    persist('Queued linked payroll reversal and replacement',true)
  },'Queue reallocation')
}

function acknowledgePayrollCorrection(id){
  const batch=payrollBatches().find(b=>b.id===id)
  if(!payrollReviewer()||failed||!batch?.corrects||!batch.lines.every(l=>payrollStatus(l)==='Pending'))return
  for(const line of batch.lines){
    const a=latestPayAttempt(line)
    line.attempts.push(payrollEvent(a.costCenter,a.rev,'Accepted','Simulated receiver acknowledged both correction lines'))
  }
  persist('Acknowledged linked payroll correction',true)
}

function downloadShiftlineCsv(filename,rows){
  const csv=rows.map(row=>row.map(value=>{
    let text=String(value??'')
    if(typeof value==='string'&&/^\s*[=+\-@\t\r]/.test(text))text="'"+text
    return '"'+text.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  const link=document.createElement('a')
  link.href=url
  link.download=filename
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

function downloadPayroll(id){
  const batch=payrollBatches().find(b=>b.id===id)
  if(!payrollReviewer()||!batch)return
  const lines=batch.lines.filter(l=>payrollStatus(l)==='Pending')
  if(!lines.length)return
  downloadShiftlineCsv('shiftline-payroll-'+batch.d+'.csv',[
    ['Batch ID','Corrects line ID','Line ID','Revision','Employee ID','Staffing date','Tour ID','Source punch IDs','Home unit','Worked unit','Paying cost center','Earning code','Minutes','Hours','Premium minutes','Pay profile','Policy','Policy revision','Premium percent'],
    ...lines.map(l=>{const a=latestPayAttempt(l);return [batch.id,batch.corrects??'',payrollExportKey(l,a),a.rev,batch.employeeId,batch.d,l.tourId,[...new Set(l.segments.flatMap(s=>s.source))].join(' '),batch.homeUnitId,l.workedUnit,a.costCenter,l.code,l.minutes,payHours(l.minutes),l.premiumMinutes,batch.profile,batch.policy,batch.policyRevision??0,batch.premiumPercent??50]})
  ])
}

let payrollEmployee=0
function payrollBoard(){
  if(![0,1,3,5].includes(role))return ''
  if(!db.staff[payrollEmployee])payrollEmployee=0
  const ledger=payrollLedger(D,payrollEmployee)
  const {person,rows,issues,warnings,planned,elapsed,direct,paid}=ledger
  const batches=payrollBatches().filter(b=>b.d===date&&b.employeeId===person.id)
  const sentTours=new Set(batches.flatMap(b=>b.lines.map(l=>l.tourId)))
  const canApprove=payrollReviewer()&&!issues.length&&payableLines(ledger).some(l=>!sentTours.has(l.tourId))
  return `<section class="pad"><div class=row><h2>Worked ledger</h2><select aria-label="Payroll employee" onchange="payrollEmployee=+this.value;render()">${staff(payrollEmployee)}</select></div>
    <p>${planned} scheduled · ${elapsed} elapsed · ${direct} direct by attendance · ${paid} payable minutes</p>
    ${issues.map(s=>`<p class=danger>${esc(s)}</p>`).join('')}${warnings.map(s=>`<p>${esc(s)}</p>`).join('')}
    ${rows.map(r=>`<div class="list row">${tm(r.a)}–${tm(r.b)} · ${U[r.u]??'Unknown unit'} · ${r.activity} <b class=right>${r.minutes} min</b></div>`).join('')||'<p>No worked intervals recorded.</p>'}
    ${payrollReviewer()&&ledger.open&&!ledger.open.meal&&issues.length===1?'<button class=next onclick="addMissingClockOut(payrollEmployee)">Record missing clock-out</button>':''}
    ${canApprove?'<button class="primary next" onclick="payrollApprove(payrollEmployee)">Review and approve</button>':''}</section>
    <section class="pad next"><h2>Local payroll batches</h2><p>Weekly premium: ${hospitalPolicy('payroll').premiumPercent}% above ${payHours(payrollThreshold())} paid hours. ${hospitalPolicy('payroll').paidTravel?'Travel pays to '+esc(travelCostCenter()):'Travel is unpaid under the current policy'}.</p>
    ${batches.map(payrollBatchView).join('')||'<p>No approved batches for this date and employee.</p>'}</section>`
}

function payrollBatchView(batch){
  const totals=['Accepted','Rejected','Pending'].map(state=>`${state} ${totalMinutes(batch.lines.filter(l=>payrollStatus(l)===state))} min`)
  return `<div class=list><div class=row><b>${batch.corrects?'Linked reallocation · ':''}${totals.join(' · ')}</b>
    ${payrollReviewer()&&batch.corrects&&batch.lines.every(l=>payrollStatus(l)==='Pending')?`<button onclick="acknowledgePayrollCorrection('${batch.id}')">Acknowledge correction</button>`:''}
    ${payrollReviewer()&&batch.lines.some(l=>payrollStatus(l)==='Pending')?`<button class=right onclick="downloadPayroll('${batch.id}')">Download pending CSV</button>`:''}
    </div>${batch.lines.map(line=>{
      const status=payrollStatus(line), last=latestPayAttempt(line)
      const args=`'${batch.id}','${line.key}'`
      return `<div class=list><div class=row><b>${line.code} · ${esc(last.costCenter||'Unmapped')}</b>
        ${line.premiumMinutes?line.premiumMinutes+' premium min':payHours(line.minutes)+' h'} · ${status} · Revision ${last.rev}
        ${payrollReviewer()&&!batch.corrects&&status==='Pending'?`<button onclick="payrollRespond(${args},true)">Accept line</button><button onclick="payrollRespond(${args},false)">Reject line</button>`:''}
        ${payrollReviewer()&&status==='Rejected'?`<button onclick="payrollRetry(${args})">Correct rejected line</button>`:''}
        ${payrollReviewer()&&Math.max(line.minutes,line.premiumMinutes)>0&&status==='Accepted'&&!payrollBatches().some(b=>b.corrects===payrollExportKey(line,last))?`<button onclick="correctAcceptedPayroll(${args})">Reallocate accepted line</button>`:''}
        </div><details><summary>Line history</summary>${line.attempts.map(a=>`<p>${esc(a.actor)} · ${esc(a.at)} · ${a.state} · ${esc(a.costCenter||'Unmapped')} · ${esc(a.reason)}</p>`).join('')}</details></div>`
    }).join('')}</div>`
}
