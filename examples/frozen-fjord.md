## Objective

Improve the sky and icy water reflections in Frozen Fjord, a Godot desktop exploration game. Give the fjord a more cohesive sky and lighting treatment, and keep the distant ridge visible in the water when the peaks move beyond the screen edge. Maintain 90 FPS on Windows desktop at 1440p, approximately 11.1 ms per frame. Preserve sled movement and the existing cave lighting.

Inspect the relevant code and resources before editing. Implement the changes in the current project using its existing conventions.

## Scope and constraints

Focus on `res://coast/Fjord.tscn` and `res://lighting/FjordSky.tres`. The game uses a shared environment resource. Establish which scenes and resources depend on it before making changes. Keep the visual improvements local to the fjord and avoid modifying the shared cave environment.

The distant peaks currently disappear from icy water reflections when they leave the screen. Investigate the actual reflection pipeline before selecting a solution. The target hardware is specified only as Windows desktop at 1440p. Determine whether the repository identifies a reference GPU or performance configuration before drawing conclusions about the frame budget.

## Implementation plan

1. **Trace the active rendering configuration**

   Inspect the project configuration, engine version, active rendering method, desktop export settings and any quality overrides. Open `res://coast/Fjord.tscn` and follow its environment, camera, directional light, terrain, water material and shader references. Determine what `res://lighting/FjordSky.tres` contains and how it is assigned. Trace the cave scene’s environment dependencies, including nested resources and runtime overrides. Check which reflection techniques the active renderer supports before choosing APIs. Identify whether the water samples screen-space reflections, environment radiance, reflection probes, a custom texture or a combination of these.

2. **Establish a visual and performance baseline**

   Run the existing desktop build workflow where available. Orbit the frozen pier and identify a reproducible camera angle where the ridge remains geometrically visible in the water while leaving the main camera view. Capture the transition, sky horizon, water highlights and cave lighting. Record frame times at 1440p using the existing graphics settings, including representative views with substantial water coverage. Check GPU and CPU timings where available. Use this baseline to distinguish missing reflection data from material, culling or rendering configuration problems and to establish how much rendering time is available.

3. **Isolate the fjord environment**

   Follow the resource ownership discovered in the first step. If `FjordSky.tres` is already exclusive to the fjord, update it directly where appropriate. If an environment, sky, sky material or other affected subresource is shared with the cave, create a fjord-specific resource or local override and assign it through `Fjord.tscn`. Duplicate only the nested resources that require independent values. Check for scripts that reassign the shared environment during scene transitions. Preserve existing cave references and global rendering defaults. Avoid introducing per-frame resource duplication or retaining scene-specific resources after unloading the fjord.

4. **Refine the sky and outdoor lighting**

   Build on the existing art direction. Aim for a readable cold atmospheric gradient, a believable transition toward the horizon and clear separation between the distant peaks and sky. Keep the sky’s brightest region consistent with the existing directional light and preserve the readability of snow, ice and shaded terrain. Adjust the existing sky material, procedural parameters or panorama treatment according to the resource type discovered earlier. Check how sky radiance contributes to ambient lighting and reflective materials, especially where brighter sky values could wash out snow or overpower water highlights. Watch for horizon seams, gradient banding, clipped highlights and excessive radiance updates. Prefer a static or infrequently updated sky when the scene permits it. A simpler procedural gradient or existing baked panorama is the lower-cost fallback if a more detailed shader exceeds the available budget.

5. **Provide persistent ridge reflection data**

   Determine whether the disappearing ridge results from screen-space sampling losing access to off-screen geometry. If confirmed, supply a reflection source that contains the actual distant ridge independently of the main camera. For largely static scenery, investigate a locally positioned reflection probe with a suitable capture range, influence volume, visibility mask and update policy supported by the active renderer. Verify that the capture includes the peaks and excludes problematic self-reflection from the water. If the water uses a custom shader, establish whether it receives probe lighting or requires explicit integration with a captured environment texture.

   Evaluate the reflection from multiple positions along the pier. A probe can introduce parallax errors, visible boundaries or a ridge that appears to slide across the water. If those errors are unacceptable and the measured budget permits, consider a mirrored-camera planar reflection with appropriate clipping, visibility filtering and reduced render resolution. Avoid recursive water rendering and unnecessary duplicate scene passes. For a lower-cost alternative, use a static ridge-inclusive cubemap or equivalent directional capture when the distant terrain and lighting allow it. A sky-only fallback will omit the ridge unless its capture explicitly includes the landscape.

6. **Integrate reflections with the ice material**

   Preserve the existing water and ice character. Keep the reflected ridge recognizable at grazing angles while allowing surface roughness, normal detail and the material’s existing Fresnel response to soften it naturally. Where screen-space reflections already provide useful nearby detail, retain them if supported and blend toward the persistent source as screen-space coverage becomes unreliable. Check the engine’s existing blending behavior before adding custom shader logic. Prevent double brightness, abrupt edge transitions, ghosting and reflections that remain excessively sharp across rough ice. If combined techniques are too expensive, prioritize the persistent reflection source and simplify secondary reflection detail.

7. **Profile, stabilize and isolate the changes**

   Repeat the baseline camera route at 1440p on Windows desktop. Compare frame times with each major visual change enabled independently. Tune reflection capture resolution, update frequency, visibility masks and shader cost according to measured bottlenecks. Include initial capture, camera movement and scene re-entry when checking for stalls. If a viewport or runtime capture is introduced, ensure its lifetime follows the fjord scene and that it stops rendering when unused. Keep changes localized so the sky and reflection adjustments can be disabled or reverted independently through their resource assignments. Preserve unrelated changes and avoid edits to sled physics, controls or movement scripts.

## Acceptance checks

- Orbit the frozen pier in the desktop build. Move the distant peaks fully beyond the screen edge while their reflection should remain visible. Confirm that the reflected ridge persists without an abrupt disappearance or obvious transition.
- Reverse the orbit and move along the pier. Confirm that the reflection remains spatially convincing without conspicuous sliding, capture boundaries, flickering or duplicated highlights.
- Inspect the horizon and mountains from the pier and the surrounding coast. Confirm that the sky improves ridge separation, remains consistent with the directional light and preserves detail in snow and ice.
- Measure the same representative desktop route at 1440p. Verify whether the game maintains 90 FPS, approximately 11.1 ms per frame, and report the tested hardware, graphics settings and any sustained or recurring budget overruns.
- Enter the cave after orbiting the pier. Compare its lighting, ambient color and exposure with the baseline. Return to the fjord and repeat the transition to check for leaked overrides, stale reflections or accumulating rendering work.
- Ride the sled through an existing traversal route. Confirm that steering, acceleration, braking and collision behavior remain consistent with the baseline.
- Review the final diff and resource dependencies. Confirm that the shared cave environment and unrelated project changes remain intact.

## Deliverable

Implement the sky and reflection improvements in the repository. Summarize the changed files, the diagnosed cause of the disappearing ridge, the selected rendering approach and its performance tradeoffs. Include before-and-after visual evidence and measured frame times where available. Explain how to revert the fjord-specific changes independently. Clearly identify any checks that could not be performed, particularly Windows desktop performance at 1440p, and distinguish measured results from expected behavior.
