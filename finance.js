function laborMinutes(d){
  const week=Array.from({length:7},(_,k)=>readDay(plus(weekStartDay(d),k)))
  const totals=db.staff.map(()=>({daily:0,weekly:0}))
  for(const day of week){
    function add(i,n){
      totals[i].weekly+=n
      if(day===db.d[d])totals[i].daily+=n
    }
    for(const x of day.s)add(x.i,x.b-x.a)
    for(const b of breakRows(day)){
      const i=db.staff.findIndex(p=>p.id===b.relief)
      if(i>=0&&occupied(b)&&!coverageError(b,day))add(i,breakEnd(b)-b.a)
    }
  }
  return totals
}
tabs.push('Labor costs')
navIcons.push('graph')
for(const i of [0,1,3,5])roles[i][2].splice(2,0,18)
const sampleRates={'Full-time':60,'Part-time':60,'Per diem':72,Traveler:115,'Float pool':68}
const scenarios=new Map()
const rateFor=kind=>(scenarios.get(db)||hospitalPolicy('payroll').rates)[kind]
const usd=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'})
function addedCost(kind,weekly,extra){
  return rateFor(kind)*(extra+payrollPremium()*Math.min(extra,Math.max(0,weekly-payrollThreshold())))/60
}
function laborReport(d){
  const groups=classes.map(kind=>({kind,minutes:0,base:0,ot:0,premium:0}))
  const total={minutes:0,base:0,ot:0,premium:0}
  laborMinutes(d).forEach(({weekly},i)=>{
    const kind=db.staff[i].kind,rate=rateFor(kind),ot=Math.max(0,weekly-payrollThreshold())
    for(const row of [total,groups.find(g=>g.kind===kind)]){
      row.minutes+=weekly
      row.ot+=ot
      row.base+=weekly*rate/60
      row.premium+=ot*rate*payrollPremium()/60
    }
  })
  const agency=groups.find(g=>g.kind==='Traveler')
  return {groups,total,agency,share:total.minutes?100*agency.minutes/total.minutes:0}
}
function changeRates(){
  modal('Model hourly rates',classes.map((kind,i)=>`<label>${kind} · USD/hour<input type=number min=1 max=1000 step=0.01 required name=r${i} value="${rateFor(kind)}"></label>`).join('')+
    '<p>Applies to this hospital and its candidate comparisons until reload. Use synthetic rates only.</p>',v=>{
      scenarios.set(db,Object.fromEntries(classes.map((kind,i)=>[kind,+v['r'+i]])))
      dlg.close()
      render()
    },'Apply rates')
}
function laborBoard(){
  if(![0,1,3,5].includes(role))return ''
  const {groups,total,agency,share}=laborReport(date)
  const start=weekStartDay(date),hours=n=>(n/60).toFixed(1)+' h'
  const stats=[['Projected cost',usd(total.base+total.premium)],['Base cost',usd(total.base)],['OT premium',usd(total.premium)],['Agency hours',share.toFixed(1)+'%']]
  return `<section class="planbar row pad"><b>${esc(db.name)} · ${pretty(start)} – ${pretty(plus(start,6))}</b>
    <button class=right onclick="changeRates()">Model hourly rates</button>
    ${scenarios.has(db)?'<button onclick="scenarios.delete(db);render()">Reset rates</button>':''}</section>
    <div class="metrics laborStats">${stats.map(([label,n])=>`<section>${label}<b>${n}</b></section>`).join('')}</div>
    <section class="pad next"><h2>Weekly cost by employment type</h2>
    <p>${hours(total.minutes)} scheduled · ${hours(total.ot)} overtime · ${hours(agency.minutes)} agency (travelers)</p>
    ${groups.map(g=>`<div class=list><div class=row><b>${g.kind}</b> ${usd(rateFor(g.kind))}/h <b class=right>${usd(g.base+g.premium)}</b></div>
      <progress style="width:100%;accent-color:#087563" aria-label="${g.kind} cost" value="${g.base+g.premium}" max="${total.base+total.premium||1}"></progress>
      <small>${hours(g.minutes)} scheduled · ${hours(g.ot)} OT · ${usd(g.premium)} premium</small></div>`).join('')}</section>
    <p>${scenarios.has(db)?'Custom session rates':'Sample rates'} · Staffing-week projections include sample rosters, travel, paid breaks and relief. Each RN earns an illustrative ${hospitalPolicy('payroll').premiumPercent}% premium above ${payHours(payrollThreshold())} hours. Excludes differentials, benefits and unconfirmed offers. For scenario planning only.</p>
    ${workPolicyPanel(date)}
    ${coordinator()?'<button class=primary onclick="go(15)">Compare offers in staffing requests →</button>':''}`
}
