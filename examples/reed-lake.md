## Objective

Improve the sky and lake reflections in Reed Lake, a Three.js browser canoe game. Create a convincing sky with a stable horizon, make the lake feel like water at grazing angles, and eliminate distracting highlight popping during camera turns. Target 60 FPS, approximately 16.7 ms per frame, in a laptop browser using WebGL on integrated graphics at 1080p.

Implement the changes in the current project. Inspect the relevant code before editing and follow existing conventions. Focus on `src/world/sky.ts` and `src/water/LakeSurface.ts`. Preserve canoe controls, introduce no new dependencies, and avoid per-frame cube captures.

## Implementation plan

1. **Inspect the existing rendering pipeline**

   Read `src/world/sky.ts` and `src/water/LakeSurface.ts`, then trace their initialization, update calls, scene lighting, camera handling and resource disposal. Confirm the active Three.js version using the manifest, lockfile and available installation. Check the actual WebGL renderer configuration, shader conventions, color management, tone mapping, pixel ratio and existing render passes before selecting APIs. Determine whether the static sky texture also supplies environment lighting or water reflections. Identify how dusk is represented and whether another component owns the sun direction or atmospheric colors. Keep edits within the two named files wherever possible and limit any necessary integration changes to their direct callers.

2. **Establish a reproducible baseline**

   Replay the boathouse route at dusk and record a repeatable camera pan that includes the horizon, bright sky reflections, shoreline and nearby water. Capture reference images and frame timings at 1080p on the target hardware when available. Record the browser, GPU, drawing-buffer dimensions and relevant quality settings. Inspect the current water shader or material to isolate the cause of popping. Check reflection-coordinate discontinuities, texture seams, normal-map aliasing, narrow specular lobes, incorrect view vectors and camera-dependent lighting. Use temporary diagnostic outputs where useful. Let the observed failure determine which calculations need correction.

3. **Build a coherent dusk sky**

   In `src/world/sky.ts`, produce a smooth transition from deeper overhead colors to a softer, brighter horizon, with restrained warmth near the setting sun. Preserve the existing art direction and any useful detail in the static texture. Prefer a lightweight directional shader or an enhancement to the existing sky material when the texture lacks sufficient atmospheric variation. Derive the sky color from normalized world-space viewing directions and the existing lighting state. Keep the horizon aligned with the world as the canoe moves and the camera rotates, while respecting intentional camera pitch and roll. Prevent sky geometry from interfering with scene depth. Check for texture seams, gradient banding and overexposed sun regions after tone mapping. If procedural shading is too expensive, retain the texture and apply a simple horizon gradient and directional tint.

4. **Connect sky appearance to reflected light**

   Establish a consistent source for sky colors, sun direction and intensity across `src/world/sky.ts` and `src/water/LakeSurface.ts`. Reuse existing shared lighting state if available. Otherwise, expose only the parameters or texture references the lake needs through the current initialization and update pattern. Evaluate reflected sky directions using the same coordinate conventions and linear color space as the visible sky. If the project already uses a suitable environment map, reuse its filtered levels where supported. If the sky is procedural, consider a simplified version of its directional color calculation for water. Avoid redundant environment generation, double application of tone mapping and visible mismatches at the horizon. Preserve existing shoreline or object reflections where present.

5. **Replace the flat mirror appearance**

   In `src/water/LakeSurface.ts`, use a view-dependent Fresnel response to strengthen reflections toward grazing angles and reveal more of the existing water color when looking downward. Introduce or refine subtle, continuous surface variation using the existing wave or normal data. If additional variation is needed, combine a small number of differently oriented, world-anchored wave patterns with restrained animation. Normalize the resulting normals and keep light, view and reflection vectors in a consistent coordinate space. Let the changing surface gently break up bright reflections while maintaining a readable shoreline and horizon. Reduce distant high-frequency detail to prevent shimmering and excessive distortion. On integrated graphics, favor fewer filtered normal samples or inexpensive analytic waves over additional render passes.

6. **Stabilize moving highlights**

   Correct the cause identified during the baseline pan. Compute the view direction from the camera and surface position consistently, and use a shared sun direction for direct highlights and sky appearance. Give the specular response enough width to remain visible across neighboring pixels without turning into a broad white patch. Where appropriate, use roughness-aware environment filtering, mipmapped normal textures or derivative-based attenuation of undersampled detail supported by the active renderer. Check for abrupt thresholds, invalid shader math and discontinuities near grazing angles. If advanced filtering is too costly, use a modest minimum roughness and distance-based normal attenuation. Verify that the result responds immediately to camera movement without temporal smearing.

7. **Integrate and profile the changes**

   Reuse materials, textures, vectors and uniforms across frames. Update time-dependent values through the existing game loop and dispose of newly owned GPU resources through the established lifecycle. Avoid per-frame allocations, shader recompilation and cube captures. Profile the same dusk route after warm-up, comparing frame-time distribution and visible stutter with the baseline against the full 16.7 ms frame budget. If necessary, simplify the most expensive sky calculations or water samples first. Preserve resolution and existing gameplay settings during comparisons. Isolate regressions by comparing sky and water changes independently. Keep the diff focused so either change can be reverted through its own material or shader edits without disturbing unrelated work.

## Acceptance checks

- Replay the boathouse route at dusk and compare the same camera pan before and after. The sky has a coherent dusk gradient, and the horizon remains stable without visible seams, slipping or unintended jumps.
- Look across the lake at a shallow angle, then tilt downward toward the canoe. Reflections strengthen smoothly toward the horizon, while nearby water retains visible color and subtle surface variation.
- Pan slowly and rapidly through the brightest reflected region in both directions. Highlights move continuously without conspicuous flashing, popping or persistent trails.
- Observe the shoreline and distant water while moving forward. Surface detail remains anchored to the world, with no distracting shimmer or excessive reflection distortion.
- Repeat the route using the existing canoe controls. Steering, acceleration, camera behavior and input responsiveness remain unchanged.
- Measure sustained performance at 1080p in a laptop browser on integrated graphics against the 60 FPS target of approximately 16.7 ms per frame. Report measured results and significant frame-time spikes.
- Run the repository’s applicable existing checks and inspect the browser console for shader compilation errors or WebGL warnings. Confirm that no dependencies or per-frame cube captures were added.

## Deliverable

Implement the changes and provide a concise summary of modified files, rendering decisions and verification results. Include matched before-and-after captures and performance measurements when available. Identify any checks that could not be completed, especially target-hardware testing, and distinguish measured results from expected improvements. Explain how to revert the sky and water changes independently. Preserve all unrelated changes.
