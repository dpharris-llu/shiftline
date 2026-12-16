tabs.push('Credentials')
navIcons.push('users')
roles.forEach(r=>r[2].splice(3,0,19))
const clinicalKeys=['RN','BLS','ACLS']
const credentialDays=new WeakMap()
function rosterDate(day){
  return day===D?date:credentialDays.get(day)||Object.keys(db.d).find(d=>db.d[d]===day)||date
}
function requiredCards(u){
  if(db.units[u]?.requiredCards)return db.units[u].requiredCards
  return /Stepdown|Medical ICU|Surgical ICU|Critical Care|Emergency/.test(unitNames[site][u])?clinicalKeys:clinicalKeys.slice(0,2)
}
const sampleCards=new WeakMap()
function expiry(p){
  if(p.clinicalExpiry)return p.clinicalExpiry
  if(sampleCards.has(p))return sampleCards.get(p)
  const n=Number(p.id.split('-RN')[1])
  const record={RN:plus(db.anchor,730),BLS:plus(db.anchor,n>220&&n%10===0?-1:n%17===0?21:365),ACLS:plus(db.anchor,365)}
  sampleCards.set(p,record)
  return record
}
function credentialIssue(p,u,d,end){
  if(!p?.skills.includes(u))return 'Missing unit competency'
  const last=end>1440?plus(d,1):d
  const record=expiry(p)
  for(const k of requiredCards(u)){
    if(!record[k])return k+' missing'
    if(record[k]<last)return k+' expired · '+record[k]
  }
  return ''
}
function eligibleRoster(day,rows){
  const d=rosterDate(day)
  return rows.flatMap(x=>{
    if(x.u===8)return [x]
    const p=db.staff[x.i]
    if(!credentialIssue(p,x.u,d,x.b))return [x]
    if(x.a<1440&&x.b>1440&&!credentialIssue(p,x.u,d,1440))return [{...x,b:1440}]
    return []
  })
}
let cardFilter='All',cardSearch=''
function editCards(i){
  if(![0,1].includes(role))return
  const p=db.staff[i],record=expiry(p)
  modal('Clinical credentials · '+p.n,'<p>Synthetic dates only. Leave blank for missing. Valid through the date shown. Changes immediately recalculate coverage.</p>'+
    clinicalKeys.map(k=>`<label>${k} valid through<input type=date name=${k} value="${record[k]||''}"></label>`).join(''),v=>{
      if(clinicalKeys.some(k=>v[k]&&v[k].length!==10))return 'Use a four-digit year.'
      p.clinicalExpiry=Object.fromEntries(clinicalKeys.map(k=>[k,v[k]||null]))
      persist(p.n+' · Clinical credentials · '+clinicalKeys.map(k=>k+' '+(v[k]||'missing')).join(', '))
    },'Save credentials')
}
function credentialBoard(){
  const mine=role===4,manage=[0,1].includes(role)
  const until=plus(date,30)
  const rows=db.staff.map((p,i)=>{
    const record=expiry(p)
    const keys=p.skills.some(u=>requiredCards(u).length===3)?clinicalKeys:clinicalKeys.slice(0,2)
    const status=keys.some(k=>!record[k]||record[k]<date)?'Action needed':keys.some(k=>record[k]<=until)?'Due in 30 days':'Current'
    const risks=D.s.filter(x=>x.i===i&&x.u!==8&&credentialIssue(p,x.u,date,x.b))
    return {p,i,record,status,risks}
  }).filter(x=>!mine||x.i===selfId)
  const filters=['All','Action needed','Due in 30 days','Current','Shift risks']
  const matches=(x,f)=>f==='All'||x.status===f||f==='Shift risks'&&x.risks.length
  const shown=rows.filter(x=>mine||matches(x,cardFilter)&&(x.p.n+' '+x.p.id).toLowerCase().includes(cardSearch.toLowerCase()))
  return `<section class="pad next"><h2>Clinical credentials · ${pretty(date)}</h2>
    <p>Credential dates are synthetic and unverified. Unit requirements are set in Hospital network.</p>
    <details><summary>Credential requirements by unit</summary>${db.units.map((x,u)=>`<p>${esc(x.name)} · ${requiredCards(u).join(', ')||'No cards configured'}</p>`).join('')}</details>
    ${mine?'':`<div class=row><input type=search aria-label="Find nurse" placeholder="Name or staff ID" value="${esc(cardSearch)}" onchange="cardSearch=this.value;render()">
    <select aria-label="Credential status" onchange="cardFilter=this.value;render()">${filters.map(f=>opt(f,f+' · '+rows.filter(x=>matches(x,f)).length,cardFilter)).join('')}</select><small>Press Enter to search</small></div>`}</section>
    <section class=next>${shown.map(({p,i,record,status,risks})=>`<div class=list>
      <div class=row><b>${esc(p.n)}</b> <small>${esc(p.id)}</small><span class="badge right ${status==='Current'?'':'warn'}">${status}</span></div>
      <p>${clinicalKeys.map(k=>k+' · '+(record[k]||'Missing')).join('　')} ${p.clinicalExpiry?'':' · Sample defaults'}</p>
      <small>Competencies · ${p.skills.map(u=>U[u]).join(', ')}</small>
      ${p.specialties?.length?`<p>Specialties · ${p.specialties.join(', ')}</p>`:''}
      ${risks.map(x=>`<p class=danger>${U[x.u]} · ${tm(x.a)}–${tm(x.b)} · ${credentialIssue(p,x.u,date,x.b)} · Review coverage</p>`).join('')}
      ${manage?`<div class=row><button onclick="editCards(${i})">Edit credentials</button><button class=link onclick="profile(${i})">Edit competencies</button><button class=link onclick="editSpecialties(${i})">Edit specialties</button></div>`:''}</div>`).join('')||'<p class=pad>No matching nurses.</p>'}</section>`
}
