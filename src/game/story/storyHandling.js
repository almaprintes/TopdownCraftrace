// Skill scales represent how much of the stock car the pilot can use.
// The chassis, tyres, engine, straight-line speed and race rules don't change.
const axes=Object.freeze({
 trazada:[.83,1.05,260],
 frenada:[.84,1.07,230],
 regularidad:[.77,1.13,280]
});
export function storyHandling(skills){
 const scale=key=>{
  const [debut,ceiling,curve]=axes[key];
  const raw=skills?.[key],xp=Number.isFinite(raw)?Math.max(0,raw):0;
  return debut+(ceiling-debut)*(1-Math.exp(-xp/curve));
 };
 return Object.freeze({trazada:scale('trazada'),frenada:scale('frenada'),regularidad:scale('regularidad')});
}
