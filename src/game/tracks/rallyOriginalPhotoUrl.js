// The Pages build may store editor-only originals at an immutable URL in
// the same public GitHub repository. The rendered rally art stays on Pages.
const SHA=/^[a-f0-9]{40}$/;
const TILE=/^hd_-?\d+_-?\d+\.webp$/;
const ATLAS=/^[a-z0-9-]+$/;
const repo='https://raw.githubusercontent.com/almaprintes/TopdownCraftrace/';

export function rallyOriginalPhotoUrl(root,file,pin=import.meta.env?.VITE_TDR_RALLY_SOURCE_PIN,
  refs=import.meta.env?.VITE_TDR_RALLY_SOURCE_ATLASES){
  const folder=String(root).split('/').filter(Boolean).at(-1);
  if(!SHA.test(pin||'')||!ATLAS.test(folder||'')||!TILE.test(file)||
    typeof refs!=='string'||!refs.split(',').includes(folder))return root+file;
  return repo+pin+'/public/assets/tracks/'+folder+'/'+file;
}
