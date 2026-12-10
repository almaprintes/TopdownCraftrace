import './aiRaceEloBadge.css';

export function aiRaceEloBadge(change){
  if(!change)return null;
  const line=document.createElement('span'),delta=document.createElement('b');
  line.className='tdr-ai-elo-badge';
  line.append('Elo '+change.before+' → '+change.after+' ');
  delta.textContent='('+(change.delta>0?'+':change.delta<0?'−':'')+Math.abs(change.delta)+')';
  delta.dataset.form=change.delta>0?'up':change.delta<0?'down':'equal';
  line.append(delta);
  return line;
}
