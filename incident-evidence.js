const incidentTypes={
  'Projected RN shortage':'planned','Projected specialty shortage':'planned',
  'Live RN shortage':'live','Live specialty shortage':'live',
  'Acuity review':'acuity','Operational exception':'manual'
}

function incidentUnit(incident){
  return db.units.findIndex(u=>u.id===incident.unitId)
}

function incidentWindows(day,u,kind,skill,a,b){
  if(a>=b)return []
  const mode=incidentTypes[kind]
  if(mode==='planned'){
    if(skill)return plannedSpecialtyGaps(day,u,a,b).filter(g=>g.skill===skill)
    return gaps(u,day.s,day).filter(g=>intersects(a,b,g.a,g.b))
      .map(g=>({...g,a:Math.max(a,g.a),b:Math.min(b,g.b)}))
  }
  if(!skill)return liveShortages(day,u,a,b)
  const visits=indexLiveVisits(day)
  return specialtyWindows(u,liveCoverageTicks(day,u,a,b),t=>liveRosterAt(day,u,t,visits).confirmed)
    .filter(g=>g.skill===skill)
}

function incidentEvidence(incident,t){
  const u=incidentUnit(incident),day=readDay(incident.d),mode=incidentTypes[incident.kind]
  if(mode==='manual')return {t}
  if(mode==='acuity'){
    const health=acuityStatus(day,u,t)
    return {t,acuity:health?.state??'Unverified',need:required(u,t,day),floor:health?.review?.floor??null,
      reviewId:health?.review?.id??null}
  }
  if(mode==='planned'){
    const windows=incidentWindows(day,u,incident.kind,incident.skill,incident.a,incident.b)
    return {t,need:required(u,incident.a,day),available:count(u,incident.a,day.s,day),missing:Math.max(0,...windows.map(g=>g.n)),
      minutes:amount(windows)}
  }
  const current=liveUnitAt(day,u,t)
  const missing=incident.skill?specialtyShortages(u,current.confirmed).find(g=>g.skill===incident.skill)?.n??0:current.short
  return {t,need:current.need,available:current.confirmed.size,missing,
    minutes:amount(incidentWindows(day,u,incident.kind,incident.skill,incident.a,t))}
}

function trackedLiveGap(u,skill,from=Math.min(liveFrom,atMinute)){
  const t=atMinute,kind=skill?'Live specialty shortage':'Live RN shortage'
  const windows=incidentWindows(D,u,kind,skill,from,Math.min(1860,t+1))
  if(windows.at(-1)?.b!==t+1)return null
  let i=windows.length-1
  while(i>0&&windows[i-1].b===windows[i].a)i--
  return {kind,a:windows[i].a}
}
