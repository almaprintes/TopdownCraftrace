import manifest from './nativeSceneryManifest.json';
import { makeJinamarSceneryPlan } from './nativeScenery.mjs';

export const jinamarSceneryPlan=makeJinamarSceneryPlan(manifest,import.meta.env.BASE_URL||'/');
