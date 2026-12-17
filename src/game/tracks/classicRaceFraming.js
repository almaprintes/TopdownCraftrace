import {isLegacyCircuit} from './legacyCircuitPresentation.js';

// DEV only: enlarge the driving ribbon, not the route or backdrop; give back
// enough zoom that the whole wider surface and more of its verge are visible.
export const CLASSIC_DEV_TRACK_WIDTH=1.12;
export const CLASSIC_DEV_CAMERA_ZOOM=.87;
export const classicTrackWidthMultiplier=(key,dev)=>dev&&isLegacyCircuit(key)?CLASSIC_DEV_TRACK_WIDTH:1;
export const classicRaceZoomFactor=(key,dev)=>dev&&isLegacyCircuit(key)?CLASSIC_DEV_CAMERA_ZOOM:1;

