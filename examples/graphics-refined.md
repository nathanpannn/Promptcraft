## Objective

Improve the visual realism of the existing Three.js game with a convincing sunset sky, reflections that retain off-screen objects, more detailed shadows, and higher-quality visible objects. Create cohesive outdoor lighting while targeting 60 FPS at 1920 × 1080 on an integrated GPU. Keep the current camera and collision geometry unchanged.

## Implementation plan

1. **Inspect the rendering pipeline**
   Identify the installed Three.js version, renderer configuration, scene initialization, lighting, sky implementation, reflection techniques, materials, asset loading, shadow settings, and render loop. Determine how visible meshes relate to collision geometry. Establish a visual and performance baseline using representative gameplay views before editing. Follow existing conventions and reuse compatible assets and utilities.

2. **Create realistic sunset lighting**
   Improve the existing sky using a compatible procedural atmospheric shader or environment texture. Aim for a low sun, warm horizon glow, cooler upper-sky gradients, believable haze, and subtle atmospheric scattering. Coordinate sun direction, directional lighting, ambient illumination, exposure, tone mapping, and color management. Preserve gameplay visibility in shaded areas. Avoid oversaturated oranges, washed-out highlights, visible seams, and expensive per-frame atmospheric calculations.

3. **Keep off-screen objects visible in reflections**
   Inspect which surfaces need scene reflections and which objects move. Use scene-aware reflection techniques independent of the main camera’s visible frame, such as local reflection probes, selectively updated cube maps, or planar reflections for suitable surfaces. Ensure relevant moving objects remain reflected when they leave the screen. If using screen-space reflections, provide a scene-aware fallback. Match reflections to the sunset lighting, tune material roughness and metalness, cache static captures, and limit capture resolution and update frequency to control GPU cost.

4. **Increase shadow definition**
   Fit the primary light’s shadow coverage closely to the gameplay area, accounting for elongated sunset shadows. Tune map resolution, filtering, bias, and normal bias to improve contact detail and edge quality. Minimize shimmering, shadow acne, detached shadows, and abrupt coverage transitions. Prioritize meaningful shadow casters.

5. **Enhance visible objects**
   Refine prominent materials, texture filtering, normal detail, and coarse render-mesh silhouettes. Preserve art direction, placement, and gameplay behavior. Isolate visual changes from shared collision geometry. Reuse existing level-of-detail and instancing patterns where appropriate.

6. **Profile and optimize**
   Compare representative scenes against the baseline at 1080p, including reflection-heavy views. Inspect frame times, draw calls, triangle counts, and texture usage where available. Tune reflection captures and shadow costs toward the approximately 16.7 ms frame budget.

## Acceptance checks

- Sunset gradients, atmospheric depth, lighting, and shadow direction appear consistent across gameplay views.
- Relevant objects remain reflected as they cross the screen edge and move off-screen, without distracting disappearance or stale reflections.
- Shadows and prominent objects show improved detail without distracting artifacts.
- Camera configuration, movement, collision geometry, and gameplay behavior remain unchanged.
- Existing builds and relevant tests pass without new rendering errors.
- Performance targets 60 FPS at 1080p on integrated graphics.

## Deliverable

Implement the changes directly in the repository and preserve unrelated edits. Summarize modified files, visual improvements, reflection behavior, performance tradeoffs, and validation results. Include comparable before-and-after screenshots and measured performance when available. Identify the hardware and rendering resolution used, and disclose any unverified targets.
