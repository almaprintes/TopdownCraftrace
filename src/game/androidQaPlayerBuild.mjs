// Opt-in only for an isolated Android package built by the physical QA workflow.
export function androidQaPlayerBuild(native=globalThis.Capacitor){
 return typeof __TDR_ANDROID_DEV_QA__!=='undefined'&&__TDR_ANDROID_DEV_QA__===true&&
  native?.getPlatform?.()==='android'&&native?.isNativePlatform?.()===true;
}
