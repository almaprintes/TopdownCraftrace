export function isStoryCircuitCamera(scene) {
  return scene?._storyRaceContext?.round?.kind === 'circuit' && !!scene._offlineFourRace;
}

export function followStoryCircuitCar(scene) {
  const cam = scene?.cameras?.main;
  const rig = scene?.carRig;
  if (!isStoryCircuitCamera(scene) || !cam || !rig?.scene) return false;

  // Match the rendered car at preRender, not the physics sprite which may
  // already be one fixed step ahead. Camera limits must not offset the player.
  // Physics/world bounds remain unchanged.
  cam.removeBounds();
  cam.setDeadzone();
  cam.startFollow(rig, false, 1, 1, 0, 0);
  cam.centerOn(rig.x, rig.y);
  return true;
}
