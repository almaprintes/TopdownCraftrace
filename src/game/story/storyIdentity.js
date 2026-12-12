export const STORY_LIVERIES = Object.freeze({
  apex:['#f6bd75','#772b20'], aurora:['#80e5eb','#234f94'], teide:['#ff806f','#64315e'],
  atlantic:['#a9d8ff','#36536e'], lime:['#cced79','#365b48'], dusk:['#d3a9ff','#514486'],
  silver:['#e4edf4','#4a6074'], lava:['#ffa36e','#613e2d']
});
export const STORY_STYLE_IDS = Object.freeze(['attack','smooth','strategic','consistent']);
export function normalizeStoryIdentity(value){
  const raw=value && typeof value==='object'?value:{};
  const avatar=raw.avatar==='account'||Object.hasOwn(STORY_LIVERIES,raw.avatar)?raw.avatar:'';
  const n=Number(raw.number);
  return {avatar,number:Number.isInteger(n)&&n>=1&&n<=99?n:null,
    home:String(raw.home??'').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/g,' ').slice(0,40),
    style:STORY_STYLE_IDS.includes(raw.style)?raw.style:''};
}
