const timeClock=createTimeClock({
  getState:()=>({db,D,date,role}),U,$,dlg,staff,units,opt,wall,tm,min,esc,modal,persist,render,saveNetwork,encoded,randomBytes
})
const dailySchedule=createDailySchedule({
  getState:()=>({db,D,date,unit,role,selfId,atMinute}),showSchedule:()=>{unit=-1;tab=0},
  U,esc,tm,min,css,dot,opt,staff,units,person,caseCount,demand,coverageRoster,modal,sel,time,timeEnd,presetSelect,
  showBlock,go,dlg,$,persist,credentialIssue,workforceConflict,calloutConflict,breakDuty,reliefBusy,pendingOffer,
  workAssessment,assessShift,validateWork,workFields,workApproval,workSummary,omitRotation,pad,
  protectedStaffingMinimum,staffingReviewTicks,sourceSafeguardIssue,adjustedRequirement,demandAdjustmentTicks,baselinePoints,higherAcuityAt
})
const {rawRequired,required,count,gaps,amount,overview,mySchedule,cards,schedule,edit,floatForm}=dailySchedule

let initialRole=0
try{initialRole=Number(localStorage.getItem(K+'.role'))}catch{}
boot().catch(err=>{
  console.error(err)
  $('main').textContent='Unable to open the hospital demo. The previous saved data has been retained. Check browser storage and reload.'
})
