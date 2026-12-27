// Run from the project root. Exercise production functions with a fixed
// clock and small form adapters. No browser, network or third-party modules.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=f=>fs.readFileSync(f,'utf8')
const controls={}
const document={querySelector:q=>(controls[q]??={value:'',showModal(){},close(){},addEventListener(){},querySelectorAll(){return []}}),addEventListener(){}}
const context=vm.createContext({document,console,crypto,structuredClone,assert,btoa,
  snapshot:v=>{if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(v))},
  Date:class extends Date{constructor(...args){super(...(args.length?args:['2026-12-14T12:00:00Z']))}}})
for(const [,file] of read('index.html').matchAll(/src="([^"]+)"/g))
  vm.runInContext(read(file).split('boot().catch')[0],context,{filename:file})
vm.runInContext('('+scenarios.toString()+')()',context)

function scenarios(){
  network={schema:4,revision:1,sites:facilityNames.map((_,h)=>buildSite(h))}
  db=network.sites[0];role=1;day()
  profile(0)
  assert.match($('#fields').innerHTML,/value="none" selected>Unassigned/)
  let submit,html
  modal=(_,fields,fn)=>{submit=fn;html=fields}
  persist=()=>{}
  const setProfile=(i,seniorityDate,homeUnit='',targetHours='',bargainingUnit='none')=>{
    profile(i)
    return submit({kind:'Full-time',n:db.staff[i].n,u0:'on',u1:'on',u2:'on',seniorityDate,homeUnit,targetHours,bargainingUnit})
  }
  const unit=db.units[0].id
  assert.match(setProfile(0,'2031-01-01'),/seniority/)
  assert.match(setProfile(0,'2020-01-01','unknown'),/qualified/)
  assert.match(setProfile(0,'2020-01-01',unit,'10.12'),/quarter/)
  assert(!setProfile(0,'2015-04-01',unit,'36','sample-rn'))
  assert.equal(db.staff[0].targetMinutes,2160)
  assert(!setProfile(0,'2015-04-01'))
  assert.equal(db.staff[0].bargainingUnit,undefined)
  assert(!setProfile(1,'2009-05-01'))
  assert(!setProfile(2,''))
  const values={effective:date,mode:'strict',clause:'Test <rule>',tie:'seniority'}
  defaultPriority.order.forEach((k,i)=>values['group'+i]=k)
  assert.equal(priorityAt(date).mode,'off')
  role=0;const before=submit;editShiftPriority();assert.equal(before,submit)
  role=1
  const save=overrides=>{editShiftPriority();return submit({...values,...overrides})}
  assert.match(save({group0:'part'}),/exactly once/)
  assert(!save({effective:plus(date,1),mode:'off'}))
  assert(!save({}))
  assert.equal(priorityAt(date).version,2)
  assert.equal(priorityAt(plus(date,1)).mode,'off')
  assert.equal(network.sites[1].shiftPriorities,undefined)
  assert.ok(!priorityPolicyRow().includes('Test <rule>'))
  console.log('PASS profiles, removal, permissions, order validation, dating and site isolation')
  // Restrict eligible candidates to a small synthetic group via a specialty.
  for(let n=-2;n<7;n++){
    const key=plus(date,n),day=db.d[key]=readDay(key)
    day.s=day.s.filter(x=>x.i>2&&x.u!==0)
    day.acu[0]=[0,0,1,900]
  }
  const r=addCoverageRequest(date,0,660,780,'Routine','Open shift')
  r.specialty=specialties[0]
  db.staff.slice(0,3).forEach(p=>p.specialties=[r.specialty])
  stepJob(r,'Open','Test staffing')
  const rank=()=>rankCoverage(r,15).choices.map(o=>o.i).join(',')
  assert.equal(rank(),'1,0,2')
  D.s.push({i:1,u:1,a:420,b:480})
  assert(!save({tie:'hours'}))
  assert.equal(rank(),'0,2,1')
  assert(!save({}))
  assert(!setProfile(0,'2015-04-01',unit,'36'))
  assert.equal(rank(),'0,1,2')
  assert(!save({group0:'regular',group2:'home'}))
  assert.equal(rank(),'1,2,0')
  assert(!save({}))
  db.staff[0].clinicalExpiry={RN:null,BLS:null,ACLS:null}
  assert.equal(rank(),'1,2')
  delete db.staff[0].clinicalExpiry
  db.staff[0].bargainingUnit='sample-rn'
  db.collectiveAgreements=[{...sampleAgreement,version:1,effective:date,daily:60,overtimeAction:'block'}]
  assert.equal(rank(),'1,2')
  assert.doesNotMatch(marketForStaff(),/requestForm\('2026-12-14',0,420,1860,true\)/)
  availableOnly=false
  assert.match(marketForStaff(),/requestForm\('2026-12-14',0,420,1860,true\)/)
  availableOnly=true
  function marketForStaff(){role=4;const view=market();role=1;return view}
  const partial={d:date,a:660,b:720,u:0,employeeId:db.staff[0].id,pickup:true}
  assert.equal(invalid(partial,pickupAgreement(partial)),'')
  db.collectiveAgreements[0].overtimeAction='approval'
  assert.equal(rank(),'1,2,0')
  console.log('PASS seniority, missing dates, weekly hours, group reordering, credentials and CBA gates')
  const send=(i,reason='',workReason='')=>submit({i:String(i),travel:'15',priorityReason:reason,workReason})
  const show=i=>{
    $('#fields [name=travel]').value='15'
    $('#fields [name=i]').value=String(i)
    offer(r)
  }
  show(0)
  assert.match(send(0,'override','ot'),/first eligible/)
  assert(!save({mode:'exception'}))
  role=0;show(0)
  assert.match(send(0,'override','ot'),/first eligible/)
  role=1;show(0)
  assert.match(send(0,'  ','ot'),/override/)
  assert.match(send(0,'Skill mix'),/overtime/)
  db.staff[1].seniorityDate='2021-01-01'
  assert.match(send(0,'Skill mix','Recheck'),/changed/)
  show(0)
  assert(!send(0,'Skill mix','Recheck'))
  assert.equal(r.state,'Offered')
  const decision=r.history.at(-1).priorityDecision
  assert.equal(decision.first.employeeId,db.staff[1].id)
  assert.equal(decision.reason,'Skill mix')
  assert.equal(decision.overtimeReason,'Recheck')
  assert.equal(decision.ranked.length,3)
  assert.match(prioritySummary(decision),/Why this order/)
  assert.match(prioritySummary(decision),/Test &lt;rule>/)
  assert.equal(priorityExplanation(decision.first,decision.ranked[1],decision.policy),'Seniority on file.')
  assert(!checkJob(r))
  db.collectiveAgreements[0].daily=45
  assert.match(checkJob(r),/overtime changed/)
  db.collectiveAgreements[0].daily=60
  role=4;selfId=0
  assert(!jobBoard().includes('Skill mix'))
  runJob(r.id,'decline')
  submit({reason:'Unavailable'})
  assert.equal(r.state,'Open')
  role=1;assert.equal(rank(),'1,2')
  assert.equal(r.history.at(-2).priorityDecision.reason,'Skill mix')
  assert.equal(decision.ranked[0].seniorityDate,'2021-01-01')
  assert(!save({mode:'off'}))
  assert.equal(offerPriority(r,rankCoverage(r,15).choices,0),null)
  assert(!save({mode:'exception'}))
  show(1);assert(!send(1))
  assert.equal(r.state,'Offered')
  role=4;selfId=1;runJob(r.id,'accept');assert.equal(r.state,'Arriving')
  role=1
  console.log('PASS offer enforcement, stale order, overtime, history, decline, next offer and acceptance')
  const bid=(i,a,b)=>({id:uuid(),employeeId:db.staff[i].id,d:date,u:0,a,b,pickup:true,status:'Pending',note:''})
  delete db.staff[0].bargainingUnit
  assert(!setProfile(0,'2015-04-01'))
  const a=bid(0,900,1020),b=bid(1,960,1080),c=bid(2,900,1020)
  db.requests=[a,b,c]
  assert(!save({}))
  assert.equal(pickupPriority(c).position,2)
  decide(c.id,'Approved')
  assert.match(submit({priorityReason:'Test'}),/first eligible/)
  D.acu[0][2]=2
  assert(!outsidePriority(pickupPriority(b)))
  assert(outsidePriority(pickupPriority(c)))
  b.a=1020
  assert(!outsidePriority(pickupPriority(c)))
  b.a=960
  D.acu[0][2]=1
  decide(a.id,'Approved')
  db.staff[1].seniorityDate='2001-01-01'
  assert.match(submit({}),/changed/)
  assert(!save({mode:'exception'}))
  role=0;decide(a.id,'Approved')
  assert.match(submit({priorityReason:'Test'}),/first eligible/)
  role=1;decide(a.id,'Approved')
  assert.match(submit({priorityReason:'  '}),/override/)
  assert(!submit({priorityReason:'Continuity of care'}))
  assert.equal(a.status,'Approved')
  assert.equal(a.priorityDecision.reason,'Continuity of care')
  assert.equal(a.priorityDecision.first.employeeId,b.employeeId)
  assert.equal(c.status,'Declined')
  assert.equal(b.status,'Pending')
  assert(invalid(b,pickupAgreement(b)))
  const saved=pack()
  snapshot(saved);network=restore(saved);db=network.sites[0]
  assert.match(inbox(),/Continuity of care/)
  role=4;selfId=0
  assert(!inbox().includes('Continuity of care'))
  console.log('PASS competing partial bids, multiple slots, confirmation recheck, audit and restore')
}
