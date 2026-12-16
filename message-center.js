// The inbox links to existing workflow records. Opening a message only changes its read status.
const messageCenterTab=tabs.length
tabs.push('Message Center')
const readByScope=new Map()

function messageScope(){
  const recipient=role===4?db.staff[selfId].id:role
  return `${K}.messages.${db.id}.${recipient}`
}
function readMessages(){
  const scope=messageScope()
  if(!readByScope.has(scope)){
    let saved=[]
    try{saved=JSON.parse(localStorage.getItem(scope)??'[]')}catch{}
    readByScope.set(scope,new Set(Array.isArray(saved)?saved:[]))
  }
  return readByScope.get(scope)
}
function markMessagesRead(ids){
  const active=messageItems()
  const seen=readMessages()
  const updated=new Set(active.filter(item=>seen.has(item.id)).map(item=>item.id))
  ids.forEach(id=>updated.add(id))
  const scope=messageScope()
  readByScope.set(scope,updated)
  try{localStorage.setItem(scope,JSON.stringify([...updated]))}catch{}
}
function messageItems(){
  const items=[], employeeId=db.staff[selfId].id
  const jobTitles={Open:'Staffing request needs an offer',Offered:'Staffing offer awaiting your response',
    Accepted:'Review release for staffing request',Arriving:'Confirm receiving-unit handoff'}

  for(const r of attention()){
    const event=r.history.at(-1)
    items.push({id:`staffing:${r.id}:${r.state}:${event?.at??''}`,title:jobTitles[r.state],
      detail:`${db.units[r.u].name} · ${pretty(r.d)} · ${tm(r.a)}–${tm(r.b)}`,
      needsAction:true,urgent:r.priority!=='Routine',action:'Open staffing requests',open:()=>go(15)})
  }

  if(role===0||role===1){
    for(const r of pending()){
      items.push({id:`shift:${r.id}`,title:'Shift request awaiting approval',
        detail:`${employee(r.employeeId)?.n??'Employee'} · ${pretty(r.d)} · ${tm(r.a)}–${tm(r.b)}`,
        needsAction:true,action:'Open approvals',open:()=>go(10)})
    }
  }
  for(const r of workforce()){
    const consent=role===4&&r.state==='Awaiting consent'&&r.slots?.[1].owner===employeeId
    const approval=role===1&&r.state==='Pending'
    if(!consent&&!approval)continue
    items.push({id:`workforce:${r.id}:${r.state}`,title:consent?'Shift swap needs your response':
      isLeave(r)?'Leave request awaiting approval':'Shift swap awaiting approval',
      detail:`${employee(r.owner)?.n??'Employee'} · ${pretty(r.slots?.[0].d??r.d)}`,
      needsAction:true,action:'Open leave and swaps',open:()=>go(21)})
  }

  if(role===4||coordinator()||publicationManager()){
    const seen=new Set()
    for(const v of rosterVersions()){
      for(const n of v.notices){
        if(role===4&&n.employeeId!==employeeId)continue
        const key=v.d+':'+n.employeeId
        if(seen.has(key))continue
        seen.add(key)
        const state=noticeState(n),followUp=['Expired','Declined'].includes(state)
        if(role===4?(!['Delivered','Viewed','Expired'].includes(state)):!followUp)continue
        items.push({id:`roster:${v.id}:${key}:${n.deadline}:${followUp?state:'pending'}`,
          title:followUp?(state==='Expired'?'Roster response window expired':'Roster change declined'):'Roster change awaiting acknowledgment',
          detail:`${pretty(v.d)} · Roster version ${v.number}`,deadline:n.deadline,
          needsAction:role!==4||!followUp,action:'Open published roster',
          open:()=>{date=v.d;selectedPublication='';go(22)}})
      }
    }
  }

  if(role!==4){
    for(const r of incidentRows().filter(incidentOpen)){
      const owner=r.owner.role===role
      const notified=r.history.some(e=>e.kind==='Delivered'&&e.recipient?.role===role)
      if(!owner&&!notified)continue
      items.push({id:`incident:${r.id}:${r.owner.role}:${r.deadline}`,title:incidentTitle(r),
        detail:`${db.units[incidentUnit(r)].name} · ${r.severity}`,deadline:r.deadline,
        needsAction:owner,urgent:r.severity==='Urgent',action:'Open incident',open:()=>openIncident(r.id)})
    }
  }
  return items.sort((a,b)=>Number(b.needsAction)-Number(a.needsAction)||
    Number(Boolean(b.urgent))-Number(Boolean(a.urgent))||
    (a.deadline??'~').localeCompare(b.deadline??'~'))
}
function messageTopbarButton(){
  const seen=readMessages(), unread=messageItems().filter(item=>!seen.has(item.id)).length
  const label=unread?`Message Center · ${unread} unread`:'Message Center'
  return `<button type=button class=message-icon aria-label="${label}" title="${label}"
    ${tab===messageCenterTab?'aria-current="page"':''} onclick="go(messageCenterTab)">
    ${icon('message')}${unread?`<span class=message-count aria-hidden=true>${unread>99?'99+':unread}</span>`:''}</button>`
}
function openInboxItem(id){
  const item=messageItems().find(message=>message.id===id)
  if(!item)return render()
  markMessagesRead([id])
  item.open()
}
function markInboxRead(){
  markMessagesRead(messageItems().map(item=>item.id))
  render()
  $('main h1').focus({preventScroll:true})
}
function messageCenterPage(){
  const items=messageItems(),seen=readMessages()
  const card=item=>`<article class="list row message-item"><div>
    <h3>${esc(item.title)} ${seen.has(item.id)?'':'<span class="badge">New</span>'}</h3>
    <p>${esc(item.detail)}${item.deadline?' · Due '+esc(publicationTime(item.deadline)):''}</p></div>
    <button type=button class=right data-message-id="${esc(item.id)}" onclick="openInboxItem(this.dataset.messageId)">${item.action}</button></article>`
  const section=(title,rows)=>`<section class="pad next"><h2>${title}</h2>${rows.map(card).join('')||
    '<p>No items need your attention.</p>'}</section>`
  return `<div class=row><h1 tabindex="-1">Message Center</h1>
    ${items.some(item=>!seen.has(item.id))?'<button type=button class=right onclick="markInboxRead()">Mark all as read</button>':''}</div>
    ${section('Needs action',items.filter(item=>item.needsAction))}
    ${items.some(item=>!item.needsAction)?section('Updates',items.filter(item=>!item.needsAction)):''}`
}
