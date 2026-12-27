// A missing/malformed preference must never inadvertently turn advice off.
// This is an ordinary local display choice, not a race or scoring parameter.
export function copilotAdviceEnabled(storage){
  try{return JSON.parse((storage??globalThis.localStorage)?.getItem('tdr2:settings')||'{}')?.controls?.copilotAdvice!==false;}
  catch{return true;}
}
