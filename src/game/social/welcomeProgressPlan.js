// Pick a default only when it cannot overwrite both devices' changes.
export function welcomeProgressPlan({localMeaningful,localDigest,remote,receipt,previousOwner,currentId}){
  if(!remote)return localMeaningful&&previousOwner&&previousOwner!==currentId?'different-player':'new';
  if(!localMeaningful)return 'restore';
  if(localDigest===remote.digest)return 'same';
  if(receipt?.revision===remote.revision&&receipt.digest===remote.digest)return 'keep-local';
  if(receipt?.digest===localDigest&&receipt.revision<remote.revision)return 'restore';
  return 'choose';
}
