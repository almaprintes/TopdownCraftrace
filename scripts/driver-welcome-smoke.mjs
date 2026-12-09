import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {welcomeProgressPlan as plan} from '../src/game/social/welcomeProgressPlan.js';
const remote={digest:'cloud',revision:4};
const tests=[
  [{},'new'],
  [{localMeaningful:true,previousOwner:'prior',currentId:'new'},'different-player'],
  [{localMeaningful:true,currentId:'new'},'new'],
  [{remote,localMeaningful:false},'restore'],
  [{remote,localMeaningful:true,localDigest:'cloud'},'same'],
  [{remote,localMeaningful:true,localDigest:'newer',receipt:{revision:4,digest:'cloud'}},'keep-local'],
  [{remote,localMeaningful:true,localDigest:'old',receipt:{revision:3,digest:'old'}},'restore'],
  [{remote,localMeaningful:true,localDigest:'different',receipt:{revision:3,digest:'old'}},'choose'],
  [{remote,localMeaningful:true,localDigest:'different'},'choose']
];
for(const [state,expected] of tests)assert.equal(plan(state),expected);
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const main=read('src/main.js'),welcome=read('src/game/social/driverWelcome.js');
assert.match(main,/if\(!googleAuthReady\)return;[\s\S]{1,250}createGame\('app'\)/);
assert.match(main,/mountDriverWelcome\(\{callbackResult:result,onReady:resumeGameAfterAccount\}\)/);
assert.match(welcome,/account\.anonymous!==false/);
assert.match(welcome,/await setPilotName/);
assert.match(welcome,/expectedAccountId:id,expectedRevision:/);
assert.doesNotMatch(welcome,/downloadPortableSave|exportCloudProgressJson|guest|invitado/i);
assert.match(welcome,/Continuar con Google/);
assert.doesNotMatch(welcome,/data-tw-apple|startAppleWebSignIn|Continuar con Apple/);
const account=read('src/game/social/cloudAccountUi.js');
assert.match(account,/const offerAppleAccountLink=false/);
assert.match(account,/if\(showAppleAccountLink\(\)\).*prepend\(appleButton\)/);
console.log('PASS: mandatory profile gate; safe auto-restore and no silent overwrite when copies diverge.');
