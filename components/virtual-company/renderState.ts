// Shared render flags. The scene is static apart from the camera, so the sun's
// shadow map is only redrawn when the shadows can have changed: when the sun's
// shadow area follows the camera to a new spot, or when something that casts
// a shadow is added, moved or removed. Code that changes such things calls
// markShadowsDirty().

let shadowsDirty = true;

export function markShadowsDirty(): void {
  shadowsDirty = true;
}

// True once after each markShadowsDirty().
export function takeShadowsDirty(): boolean {
  const dirty = shadowsDirty;
  shadowsDirty = false;
  return dirty;
}

interface ShadowRenderer {
  shadowMap: { autoUpdate: boolean; needsUpdate: boolean };
}

// Switches the renderer to drawing shadows only on request (or back).
export function setShadowsOnDemand(renderer: ShadowRenderer, onDemand: boolean): void {
  renderer.shadowMap.autoUpdate = !onDemand;
  if (onDemand) shadowsDirty = true;
}

// Called each frame: redraws the shadow map on the next render if needed.
export function updateShadows(renderer: ShadowRenderer): void {
  if (takeShadowsDirty()) renderer.shadowMap.needsUpdate = true;
}
