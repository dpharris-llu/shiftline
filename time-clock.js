// The time clock uses attendance and device checks through explicit application services.
function createTimeClock({getState,U,$,dlg,staff,units,opt,wall,tm,min,esc,modal,persist,render,saveNetwork,encoded,randomBytes}){
  let who=0
  function view(){const {D,db,role}=getState();let ev=D.events.filter(e=>e.i===who),last=ev.at(-1),status=last?.type||'Clock out',actions=status==='Clock out'?['Clock in']:status==='Start meal'?['End meal']:['Start meal','Transfer','Clock out'],total=ev.reduce((n,e,i)=>n+(i&&ev[i-1].type!=='Clock out'&&ev[i-1].type!=='Start meal'?e.t-ev[i-1].t:0),0)
  return `<section class=pad style="margin-top:20px"><h2>Record a demo punch</h2><p>Attendance is recorded separately from planned coverage. Clock in starts a one-time location check and uses your saved demo passkey. Coordinates stay on this screen only.</p><select aria-label=Nurse ${role===4?'disabled':''} onchange="timeClock.selectEmployee(+this.value,true)">${staff(who)}</select><p>${D.s.filter(x=>x.i===who).sort((a,b)=>a.a-b.a).map(x=>U[x.u]+' '+tm(x.a)+'–'+tm(x.b)).join(' / ')||'No shift'}</p><div class=row><input type=time aria-label=Time id=punch value="${wall(last?Math.min(1860,last.t+60):D.s.find(x=>x.i===who)?.a??420)}"><select aria-label=Unit id=locationUnit>${units(last?.u??D.s.find(x=>x.i===who&&x.u!==8)?.u??db.staff[who].skills[0])+(status==='Clock out'?'':opt(8,'Transit',last?.u))}</select>${actions.map(t=>`<button class=primary onclick="timeClock.recordPunch('${t}')">${t}</button>`).join('')}</div><p id=issue class=danger></p><h2>${total} worked minutes through last punch</h2>${ev.map(e=>`<p>${tm(e.t)} · ${e.type} · ${U[e.u]}${e.checks?'<br>'+(e.checks.located?'Location received':'No location')+' · '+(e.checks.verified?'Passkey checked':'No passkey check')+(e.checks.review?' · Review requested':''):''}</p>`).join('')}</section>`}
  // Credentials and comparisons are local to this demo browser.
  const bytes = data => new Uint8Array(data)
  async function enrollDemoKey(i){
    const {db}=getState()
    const cred = await navigator.credentials.create({publicKey:{
      challenge:randomBytes(), rp:{name:'Shiftline demo'},
      user:{id:randomBytes(),name:'shiftline-demo-'+db.staff[i].id,displayName:'Shiftline demo '+db.staff[i].id},
      pubKeyCredParams:[{type:'public-key',alg:-7}],
      authenticatorSelection:{userVerification:'required',residentKey:'required'},
      timeout:60000,attestation:'none'
    }})
    const pk = cred.response.getPublicKey?.()
    if(!pk) throw Error('Unsupported key')
    const key={id:Array.from(bytes(cred.rawId)),pk:Array.from(bytes(pk))}
    db.staff[i].demoKey=key
    saveNetwork()
    return key
  }
  function rawSignature(buffer){
    const a=bytes(buffer), start=4+a[3]
    if(a[0]!==48||a[2]!==2||a[start]!==2)throw Error('Invalid signature')
    const result=new Uint8Array(64)
    for(const [end,x] of [[32,a.slice(4,start)],[64,a.slice(start+2)]]){
      const n=x[0]===0?x.slice(1):x
      if(!n.length||n.length>32)throw Error('Invalid signature')
      result.set(n,end-n.length)
    }
    return result
  }
  async function checkDemoKey(key){
    const challenge=randomBytes()
    const cred=await navigator.credentials.get({publicKey:{
      challenge,allowCredentials:[{type:'public-key',id:bytes(key.id)}],
      userVerification:'required',timeout:60000
    }})
    const {clientDataJSON,authenticatorData,signature}=cred.response
    const data=JSON.parse(new TextDecoder().decode(clientDataJSON))
    const auth=bytes(authenticatorData)
    const hash=async x=>bytes(await crypto.subtle.digest('SHA-256',x))
    const rpHash=await hash(new TextEncoder().encode(location.hostname))
    if(data.type!=='webauthn.get'||data.origin!==location.origin||data.challenge!==encoded(challenge)||
      encoded(cred.rawId)!==encoded(key.id)||(auth[32]&5)!==5||encoded(auth.slice(0,32))!==encoded(rpHash))return false
    const pk=await crypto.subtle.importKey('spki',bytes(key.pk),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
    const signed=new Uint8Array([...auth,...await hash(clientDataJSON)])
    return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pk,rawSignature(signature),signed)
  }
  // Load identical public data for every user. No coordinates in requests.
  let placeData
  async function placeName(lat,lon){
    if(!placeData)placeData=Promise.all(['california','places'].map(async file=>{
      const r=await fetch(file+'.json')
      if(!r.ok)throw Error('Place data unavailable')
      return r.json()
    })).catch(e=>{placeData=null;throw e})
    const [areas,places]=await placeData
    for(const [name,[west,south,east,north],rings] of areas){
      if(lon<west||lon>east||lat<south||lat>north)continue
      let inside=false
      for(const ring of rings){
        for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
          const x=ring[i],y=ring[i+1],xx=ring[j],yy=ring[j+1]
          if((y>lat)!==(yy>lat)&&lon<x+(xx-x)*(lat-y)/(yy-y))inside=!inside
        }
      }
      if(inside)return name+', California'
    }
    let best=25**2,result='City and state unavailable'
    const scale=Math.cos(lat*Math.PI/180)
    for(const [name,y,x] of places){
      const d=((lat-y)*111)**2+((lon-x)*111*scale)**2
      if(d<best){best=d;result='Nearest U.S. place · '+name}
    }
    return result
  }

  function clockInChecks(punch){
    const {D,db,date}=getState()
    const i=punch.i
    let key=db.staff[i].demoKey,located=false,verified=false,busy=false,locating=false
    modal('Clock in · '+tm(punch.t),`
      <p><b>${esc(db.staff[i].n)} · ${U[punch.u]} · ${date}</b></p>
      <p>Demo only. These checks run on this device. They cannot confirm employment or campus presence.</p>
      <section class="pad soft">
        <h2>1 · Phone location</h2>
        <p id="geoStatus" role="status">Request one location reading. Coordinates are neither saved nor sent to Shiftline.</p>
        <button id="geoBtn" type="button">Refresh location</button>
      </section>
      <section class="pad soft" style="margin-top:12px">
        <h2>2 · Passkey</h2>
        <p id="keyStatus" role="status">Your device chooses Face ID, fingerprint, PIN or another method. Creating a demo passkey saves it in your credential manager.</p>
        <button id="keyBtn" type="button">${key?'Verify passkey':'Create demo passkey'}</button>
      </section>
      <p>Missing a check? Save a demo punch marked for review.</p>`,
      ()=>{if(!busy&&located&&verified)finish(false)},'Confirm clock-in',
      '<button id="reviewBtn" type="button">Save for review</button>')
    const geo=$('#geoBtn'),pass=$('#keyBtn'),review=$('#reviewBtn'),geoText=$('#geoStatus'),keyText=$('#keyStatus')
    const active=()=>dlg.open&&geo.isConnected
    function update(){
      if(!active())return
      geo.disabled=locating
      pass.disabled=busy||verified
      review.disabled=busy||locating||located&&verified
      $('#submitBtn').disabled=busy||locating||!located||!verified
    }
    function finish(flag){
      if(!active()||busy)return
      D.events.push({...punch,checks:{located,verified,review:flag}})
      persist(db.staff[i].n+' · Clock in '+tm(punch.t)+(flag?' · Review requested':' · Local checks passed'))
    }
    review.onclick=()=>finish(true)
    geo.onclick=()=>{
      if(!navigator.geolocation||!isSecureContext){geoText.textContent='Location unavailable. Open the HTTPS site or save for review.';return}
      locating=true;located=false;update();geoText.textContent='Waiting for your location…'
      navigator.geolocation.getCurrentPosition(({coords})=>{
        if(!active())return
        located=true;locating=false
        const {latitude,longitude,accuracy}=coords
        geoText.innerHTML='<b>Finding city…</b><br>Latitude '+latitude.toFixed(6)+'°<br>Longitude '+longitude.toFixed(6)+'°<br>Estimated accuracy ±'+Math.ceil(accuracy)+' m'
        const city=geoText.firstChild
        placeName(latitude,longitude).then(name=>city.textContent=name).catch(()=>city.textContent='City and state unavailable')
        update()
      },e=>{
        locating=false;geoText.textContent=e.code===1?'Location denied. Allow location in site settings or save for review.':'Location unavailable. Try again or save for review.'
        update()
      },{enableHighAccuracy:true,timeout:12000,maximumAge:0})
    }
    pass.onclick=async()=>{
      if(!window.PublicKeyCredential||!isSecureContext){keyText.textContent='Passkeys unavailable. Use a supported browser over HTTPS or save for review.';return}
      busy=true;update();keyText.textContent='Follow the device prompt…'
      try{
        if(!key){
          key=await enrollDemoKey(i)
          pass.textContent='Verify passkey'
          if(!active())return
        }
        {
          verified=await checkDemoKey(key)
          keyText.textContent=verified?'Passkey verified locally.':'Verification failed. Retry or save for review.'
        }
      }catch(e){keyText.textContent='Passkey canceled or unavailable. Retry or save for review.'}
      finally{busy=false;update()}
    }
    update()
    if(key)pass.click()
    geo.click()
    dlg.addEventListener('close',()=>{geoText.textContent=''},{once:true})
  }

  function recordPunch(type){const {D,db}=getState();let t=min($('#punch').value),u=+$('#locationUnit').value,last=D.events.filter(e=>e.i===who).at(-1)
  if(t===420&&last&&last.type!=='Clock out')t=1860
  if(!(t>=420&&t<=1860)||last&&t<=last.t){$('#issue').textContent='Use a later time in the same 07:00–07:00 staffing day.';return}
  if(type!=='Clock in'&&type!=='Transfer')u=last.u
  if(type==='Start meal'&&u===8){$('#issue').textContent='End travel before starting a meal.';return}
  if(type==='Transfer'&&u===last.u){$('#issue').textContent='Choose another unit.';return}
  if(type==='Clock in')return clockInChecks({i:who,t,u,type})
  D.events.push({i:who,t,u,type});persist(db.staff[who].n+' · '+type+' '+tm(t))}
  function selectEmployee(i,refresh=false){
    who=i
    if(refresh)render()
  }

  return {view,recordPunch,selectEmployee}
}
