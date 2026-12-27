tabs.push('Demand forecast')
navIcons.push('graph')
roles.forEach((r,i)=>{if(i!==4)r[2].splice(2,0,20)})
let outlook=72,forecastUnit=-1,forecastMode='Plan'
const flowTypes=['Admissions','Discharges','Acuity increase','Acuity decrease']
const flowRows=()=>db.projections||[]
function flowEditor(id){
  if(!lead()&&!coordinator())return
  const old=flowRows().find(x=>x.id===id)
  const u=old?db.units.findIndex(x=>x.id===old.unitId):Math.max(0,forecastUnit)
  modal(old?'Edit assumption':'Add assumption',
    sel('Unit','u',units(u))+`<label>Staffing date<input type=date required name=d value="${old?.d||date}"></label>`+
    time('Effective from','a',old?.a??atMinute)+
    sel('Expected change','kind',flowTypes.map(k=>opt(k,k,old?.kind)).join(''))+
    `<label>Quantity<input name=qty type=number required min=1 max=100 value="${old?.qty||1}"></label>
    <p>Enter patients for admissions or discharges, total workload points for acuity. Each patient adds or removes ${baselinePoints(false)} base points before acuity adjustments. Changes apply until the next 07:00. Times before 07:00 fall on the following date.</p>`,v=>{
      const row={id:old?.id||uuid(),unitId:db.units[+v.u].id,d:v.d,a:min(v.a),kind:v.kind,qty:+v.qty}
      if(v.d.length!==10)return 'Use a four-digit year.'
      if(old)Object.assign(old,row)
      else (db.projections??=[]).push(row)
      forecastMode='Plan'
      if(forecastUnit!==-1)forecastUnit=+v.u
      persist('Forecast · '+U[+v.u]+' · '+v.kind+' '+v.qty+' · '+tm(row.a))
    },'Save assumption',old?`<button type=button class=danger onclick="removeFlow('${old.id}')">Remove</button>`:'')
}
function removeFlow(id){
  if(!lead()&&!coordinator())return
  db.projections=flowRows().filter(x=>x.id!==id)
  persist('Removed forecast assumption '+id)
}
function projectedLoad(day,u,t,events){
  const people=scored(day,u,t),shared=people.filter(p=>!p.dedicated)
  const dedicated=people.length-shared.length
  const sums=flowTypes.map(kind=>events.reduce((n,e)=>n+(e.a<=t&&e.kind===kind?e.qty:0),0))
  const raw=shared.length+sums[0]-sums[1],patients=Math.max(0,raw)
  const points=volume(shared)+(sums[0]-sums[1])*baselinePoints(false)+sums[2]-sums[3]
  const load=Math.min(patients*Math.max(4,baselinePoints(true)),Math.max(patients,points))
  return {census:patients+dedicated,load,limited:raw<0||load!==points,
    need:adjustedRequirement(day,u,t,protectedStaffingMinimum(day,u,t,Math.max(day.acu[u][2],dedicated+Math.ceil(load/cap())),{census:patients+dedicated,dedicated}))}
}
function sampleFlow(acu){
  const patients=Math.ceil(acu[0]*0.1)
  return [{a:600,kind:'Admissions',qty:patients},{a:780,kind:'Acuity increase',qty:patients},
    {a:900,kind:'Discharges',qty:Math.floor(patients/2)}]
}
function demandTimeline(){
  const rows=[],stop=atMinute+outlook*60
  for(let offset=0;420+offset<stop;offset+=1440){
    const d=plus(date,offset/1440),day=readDay(d),roster=coverageRoster(day)
    const start=Math.max(420,atMinute-offset),end=Math.min(1860,stop-offset)
    const ticks=new Set([start,end])
    const mark=t=>{if(start<t&&t<end)ticks.add(t)}
    for(let t=atMinute-offset;t<end;t+=360)mark(t)
    const units=day.acu.flatMap((acu,u)=>{
      if(forecastUnit!==-1&&forecastUnit!==u)return []
      const shifts=roster.filter(x=>x.u===u)
      const events=forecastMode==='Sample surge'?sampleFlow(acu):forecastMode==='Plan'?flowRows().filter(x=>x.unitId===db.units[u].id&&x.d===d):[]
      mark(acu[3]);staffingReviewTicks(day,u).forEach(mark);demandAdjustmentTicks(day,u).forEach(mark)
      for(const x of shifts.concat(day.care?.[u]||[])){mark(x.a);mark(x.b)}
      events.forEach(e=>mark(e.a))
      return [{u,shifts,events}]
    })
    const times=[...ticks].sort((a,b)=>a-b)
    times.slice(0,-1).forEach((a,i)=>{
      const b=times[i+1]
      const cells=units.map(({u,shifts,events})=>{
        const covering=shifts.filter(x=>x.a<=a&&a<x.b),have=covering.length
        const load=projectedLoad(day,u,a,events)
        return {...load,u,have,mix:specialtyShortages(u,covering.map(x=>db.staff[x.i].id)),health:acuityStatus(day,u,a),short:Math.max(0,load.need-have),base:Math.max(0,required(u,a,day)-have)}
      })
      const sum=k=>cells.reduce((n,x)=>n+x[k],0)
      rows.push({d,a,b,cells,elapsed:offset+a-atMinute,census:sum('census'),need:sum('need'),short:sum('short'),base:sum('base')})
    })
  }
  return rows
}
function demandBoard(){
  if(role===4)return ''
  const rows=demandTimeline(),write=lead()||coordinator()
  const hours=(list,k)=>list.reduce((n,x)=>n+x[k]*(x.b-x.a),0)/60
  const peak=(list,k)=>Math.max(...list.map(x=>x[k]))
  const shortage=hours(rows,'short'),baseline=hours(rows,'base')
  const stats=[['Peak census',peak(rows,'census')],['Peak RNs needed',peak(rows,'need')],['Peak RN deficit',peak(rows,'short')],['RN-hours short',+shortage.toFixed(2)]]
  const gaps=[]
  for(const row of rows)for(const x of row.cells)if(x.short){
    const last=gaps.findLast(g=>g.u===x.u)
    if(last&&last.d===row.d&&last.b===row.a&&last.need===x.need&&last.have===x.have)last.b=row.b
    else gaps.push({...x,d:row.d,a:row.a,b:row.b})
  }
  const reviewUnits=new Map()
  for(const row of rows)for(const c of row.cells)
    if(c.health&&c.health.state!=='Current'&&!reviewUnits.has(c.u))reviewUnits.set(c.u,c.health.state)
  const events=flowRows().filter(e=>forecastUnit===-1||db.units[forecastUnit].id===e.unitId).sort((x,y)=>x.d.localeCompare(y.d)||x.a-y.a)
  return `<section class="planbar pad row">${timeControls()}
    <select aria-label="Forecast horizon" onchange="outlook=+this.value;render()">${[24,48,72].map(n=>opt(n,n+' hours',outlook)).join('')}</select>
    <select aria-label="Forecast unit" onchange="forecastUnit=+this.value;render()">${opt(-1,'All units',forecastUnit)+units(forecastUnit)}</select>
    <select aria-label="Forecast mode" onchange="forecastMode=this.value;render()">${['Plan','Baseline','Sample surge'].map(k=>opt(k,k,forecastMode)).join('')}</select>
    ${write?'<button class="primary right" onclick="flowEditor()">Add assumption</button>':''}</section>
    ${reviewUnits.size?`<section class="pad next"><p class=shortage><b>Charge Nurse review needed</b> ·
      ${[...reviewUnits].map(([u,state])=>U[u]+' · '+state.toLowerCase()).join(' / ')}</p></section>`:''}
    <div class=metrics>${stats.map(([k,n])=>`<section>${k}<b>${n}</b></section>`).join('')}</div>
    <section class="pad next"><div class=row><h2>Six-hour outlook</h2><small class=right>Baseline · ${+baseline.toFixed(2)} RN-hours short</small></div>
    <p>Each bar shows peak RN demand. Red labels show uncovered RN-hours. Daily census and rosters use saved or sample data. Plan adds your assumptions until each 07:00 reset.</p>
    ${forecastMode==='Sample surge'?'<p>Sample surge replaces saved assumptions. Each day at 10:00, admissions equal 10% of the unit’s census setting rounded up. At 13:00 add one workload point per admission. At 15:00 discharge half that count rounded down.</p>':''}
    <div class=outlook>${Array.from({length:outlook/6},(_,i)=>{
      const block=rows.filter(x=>Math.floor(x.elapsed/360)===i),first=block[0],need=peak(block,'need'),gap=hours(block,'short')
      const mixGap=block.some(r=>r.cells.some(c=>c.mix.length))
      return `<details><summary><b>${pretty(plus(first.d,first.a>=1440?1:0))} · ${wall(first.a)}</b>
      <progress aria-label="Peak RN demand" max="${peak(rows,'need')||1}" value="${need}"></progress>
      <small>Up to ${peak(block,'census')} patients · ${need} RNs</small><p class="${gap?'danger':''}">${gap?+gap.toFixed(2)+' RN-h short':'RN headcount met'}${mixGap?' · Specialty gap':''}</p></summary>
      ${block.map(r=>`<p>${wall(r.a)}–${wall(r.b)} · ${r.census} patients · ${r.need} RNs required · ${r.short} short</p>${r.cells.filter(x=>x.mix.length||x.health&&x.health.state!=='Current').map(x=>
        `<p class=shortage>${U[x.u]} · ${x.mix.map(g=>g.skill+' · '+g.n+' RN short').join(' / ')}
        ${x.health&&x.health.state!=='Current'?' · Acuity '+x.health.state.toLowerCase()+' · Charge Nurse review needed':''}</p>`).join('')}`).join('')}</details>`
    }).join('')}</div></section>
    ${rows.some(r=>r.cells.some(x=>x.limited))?'<p class=danger>Check assumptions. Shared census cannot go below zero and workload is limited to 1–4 points per shared patient. Dedicated care is protected.</p>':''}
    <section class="next pad"><h2>Saved assumptions · all dates</h2>
    ${events.map(e=>`<div class="row list">${pretty(e.d)} · ${tm(e.a)} · ${U[db.units.findIndex(x=>x.id===e.unitId)]} · ${e.kind} · ${e.qty} ${write?`<button class="link right" onclick="flowEditor('${e.id}')">Edit</button>`:''}</div>`).join('')||'<p>No assumptions saved. Plan matches baseline.</p>'}</section>
    <section class="next pad"><h2>Projected gaps · staffing dates</h2>
    ${gaps.map(g=>`<div class="row list"><b>${U[g.u]}</b> ${pretty(g.d)} · ${tm(g.a)}–${tm(g.b)} · ${g.have} of ${g.need} RNs
    ${write?`<button class="right link" onclick="newJob(${g.u},${g.a},${g.b},'${g.d}')">Request one RN</button>`:''}</div>`).join('')||'<p>No projected gaps.</p>'}</section>`
}
