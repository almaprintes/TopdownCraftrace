// The restored closed-circuit catalogue, shared by every DEV mode.
export const LEGACY_CIRCUIT_IDS=Object.freeze([
  'chicane-vale','f1-baku','f1-imola','f1-jeddah','f1-melbourne','f1-miami',
  'f1-monte-carlo','f1-sakhir','f1-shanghai','forest-endurance',
  'offroad-raven-hollow','switchback-park','technical-ridge'
]);
const legacyIds=new Set(LEGACY_CIRCUIT_IDS);
export const isLegacyCircuit=id=>legacyIds.has(id);
