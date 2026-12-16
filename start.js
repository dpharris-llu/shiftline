let initialRole=0
try{initialRole=Number(localStorage.getItem(K+'.role'))}catch{}
boot().catch(err=>{
  console.error(err)
  $('main').textContent='Unable to open the hospital demo. The previous saved data has been retained. Check browser storage and reload.'
})
