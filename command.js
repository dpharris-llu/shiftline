tabs.push('Hospital command center')
navIcons.push('graph')
roles.forEach((r,i)=>{if(i!==4)r[2].splice(1,0,17)})
let horizon=240,riskOnly=false
function commandLink(){
  return role===4?'':'<button class="primary next" onclick="go(17)">Hospital command center →</button>'
}
function freePool(a,b){
  const busy=new Set(D.s.filter(x=>intersects(a,b,x.a,x.b)).map(x=>db.staff[x.i].id))
  return db.staff.filter(p=>p.kind==='Float pool'&&p.skills.some(u=>!credentialIssue(p,u,date,b))&&!busy.has(p.id)&&!workforceConflict(p.id,date,a,b)&&!reliefBusy(D,p.id,a,b)&&!pendingOffer(p.id,date,a,b))
}
function forecast(a,b){
  const eligible=coverageRoster(D)
  return D.acu.map((_,u)=>{
    const windows=gaps(u).filter(g=>intersects(a,b,g.a,g.b))
      .map(g=>({...g,a:Math.max(a,g.a),b:Math.min(b,g.b)}))
    const first=windows[0]
    const pool=freePool(first?.a??a,first?.b??b).filter(p=>!credentialIssue(p,u,date,first?.b??b))
    const specialty=plannedSpecialtyGaps(D,u,a,b,eligible),health=acuityStatus(D,u,a)
    const stateReview=Boolean(californiaUnitRule(u)&&!californiaUnitRule(u).cap)
    const status=first?.a===a?'Short now':specialty.length?'Specialty gap':first?'At risk':
      health&&health.state!=='Current'?'Acuity review needed':stateReview?'Staffing review needed':'Covered'
    const stateCount=californiaUnitRule(u)?californiaProjectedCount(eligible,u,a):0
    const stateGaps=californiaProjectedShortages(D,u,a,b,eligible)
    return {u,windows,specialty,health,pool,status,have:count(u,a),need:required(u,a),stateCount,stateGaps,stateReview}
  }).sort((x,y)=>(x.windows[0]?.a??Infinity)-(y.windows[0]?.a??Infinity)||amount(y.windows)-amount(x.windows))
}
function commandBoard(){
  if(role===4)return ''
  const a=atMinute,b=Math.min(1860,a+horizon),rows=forecast(a,b)
  const stats=[['Units short now',rows.filter(r=>r.have<r.need).length],['At risk later',rows.filter(r=>r.status==='At risk').length],['RN-hours short',+(amount(rows.flatMap(r=>r.windows))/60).toFixed(2)],['Free floats · full window',freePool(a,b).length]]
  return `<section class="planbar pad row">${timeControls()}<button onclick="go(20)">Demand forecast →</button><button onclick="go(24)">Live coverage →</button>
    <label>Look ahead <select aria-label="Look ahead" onchange="horizon=+this.value;render()">${[120,240,480,1440].map(n=>opt(n,n===1440?'Rest of day':n/60+' hours',horizon)).join('')}</select></label>
    <button class=right aria-pressed="${riskOnly}" onclick="riskOnly=!riskOnly;render()">${riskOnly?'Show all units':'Only units with gaps'}</button></section>
    <div class=metrics>${stats.map(([label,n])=>`<section>${label}<b>${n}</b></section>`).join('')}</div>
    <div class="row next"><h2>${esc(db.name)} · ${tm(a)} – ${tm(b)}</h2><small>Projected staffing · red marks shortage intervals</small></div>
    <p>Counts use scheduled coverage at board time. Float candidates may appear on multiple units. Confirm availability before assigning.</p>
    <div class=commandGrid>${rows.filter(r=>!riskOnly||r.windows.length||r.specialty.length||r.stateGaps.length||r.stateReview||r.health&&r.health.state!=='Current').map(({u,status,have,need,windows,specialty,pool,stateCount,stateGaps})=>{
      const first=windows[0]
      const tone=status==='Covered'?'green':first?.a===a?'red':'amber'
      return `<section class="pad ${tone}"><div class=row><h2>${U[u]}</h2><strong class=right>${status}</strong></div>
        <p><b>${have} / ${need}</b> RNs scheduled / required · ${caseCount(u,a)} patients</p>
        <div class=forecastBar>${windows.map(g=>`<i style="left:${100*(g.a-a)/(b-a)}%;width:${100*(g.b-g.a)/(b-a)}%"></i>`).join('')}</div>
        <div class=row><small>${tm(a)}</small><small class=right>${tm(b)}</small></div>
        ${first?`<b>${first.n} RN short · ${tm(first.a)} – ${tm(first.b)}</b>`:'<b>RN headcount met throughout this window</b>'}
        ${acuityNotice(D,u,a)}
        ${californiaCoverageNotice(D,u,a,stateCount,'projected')}
        ${californiaGapList(stateGaps,'Projected intervals below California minimum')}
        ${specialty.length?`<details open><summary>Required specialty gaps</summary>${specialtyGapRows(specialty)}</details>`:''}
        <details><summary>${pool.length} qualified floats · ${first?'first gap':'full window'}</summary><p>${pool.map(p=>esc(p.n)).join(', ')||'No free candidates'}</p></details>
        ${first?`<details><summary>Review gaps (${windows.length}) · ${amount(windows)} RN-min</summary>${windows.map(g=>`<div class="list row">${tm(g.a)} – ${tm(g.b)} · ${g.n} RN short ${role===5?'':`<button class="link right" onclick="newJob(${u},${g.a},${g.b})">Request one RN</button>
          <button class=link onclick="trackIncident('Projected RN shortage',${u},${g.a},${g.b})">Track projected gap</button>`}</div>`).join('')}</details>`:''}
      </section>`
    }).join('')||'<p>No shortages projected in this window.</p>'}</div>`
}
