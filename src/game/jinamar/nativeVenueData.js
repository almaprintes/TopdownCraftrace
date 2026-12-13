import guide from './roc-jinamar-guide.json' with {type:'json'};
import {createJinamarVenue} from './nativeVenue.mjs';
let venue;
export function getJinamarVenue(){return venue??=createJinamarVenue(guide);}
