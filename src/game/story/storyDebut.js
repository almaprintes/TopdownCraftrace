import {normalizeStoryIdentity} from './storyIdentity.js';
import {STORY_EVENTS} from './storyState.js';

// A founding story belongs to the first driver, including after a succession.
// Derive it from the saved career rather than adding a news/save migration.
export function storyDebutStory(s,{venue,language='es'}){
 const pilot=s.human.generation===1?s.human:s.lineage.find(p=>p.generation===1);
 if(!pilot?.name)return null;
 const {name,debutAge:age}=pilot,{home,number}=normalizeStoryIdentity(pilot.identity);
 const en=language==='en',t=(es,eng)=>en?eng:es;
 const track=STORY_EVENTS[0].key;
 return {kind:'debut',season:1,track,pilot,
  headline:t(`${name}, un nuevo nombre en la parrilla`,`${name}, a new name on the grid`),
  lead:t(`A los ${age} años, ${name} se incorpora al campeonato y abrirá su trayectoria en ${venue}.`,
    `At ${age}, ${name} joins the championship and is set to begin their racing career at ${venue}.`),
  paragraphs:[
   home?t(`Con ${home} como lugar de procedencia, ${name} se estrena frente a una parrilla de dieciséis rivales.`,`${name}, from ${home}, is set to make their debut against sixteen rivals.`):
    t(`Dieciséis rivales esperan al debutante. La primera clasificación será su oportunidad de hacerse un hueco en la parrilla.`,`Sixteen rivals await the newcomer. The first qualifying session will be their chance to earn a place on the grid.`),
   t('La clasificación empieza de cero. No hay un palmarés que defender, solo una primera oportunidad de dejar huella. Y eso, en una parrilla llena de nombres conocidos, ya es noticia.',
     'Everyone starts on zero points. There is no record to defend, only a first chance to make a mark. On a grid full of familiar names, that is news enough.')],
  info:t(`${age} años${number?' · Dorsal '+number:''}`,`${age} years old${number?' · No. '+number:''}`)
 };
}
