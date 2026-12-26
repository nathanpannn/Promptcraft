## Objective

Improve the visual realism of the existing Three.js game by upgrading the sky, reflections, shadow detail, and visible object quality. Create a cohesive outdoor lighting environment while targeting 60 FPS at 1920 × 1080 on an integrated GPU. Keep the current camera and collision geometry unchanged.

## Implementation plan

1. **Inspect the rendering pipeline**
   Identify the installed Three.js version, renderer configuration, scene initialization, lighting, sky implementation, environment maps, materials, asset loading, shadow settings, and render loop. Determine how visible meshes relate to collision geometry. Establish a performance and visual baseline using representative gameplay views before editing. Follow existing project conventions and reuse compatible assets and utilities.

2. **Create a realistic sky and atmospheric lighting**
   Improve the existing sky using a suitable procedural atmospheric shader or environment texture supported by the project. Aim for natural sky gradients, believable horizon haze, subtle atmospheric scattering, and a consistent sun direction. Coordinate directional lighting, ambient illumination, exposure, tone mapping, and color management. Avoid washed-out colors, excessive bloom, visible texture seams, and expensive per-frame atmospheric calculations.

3. **Improve reflections and material response**
   Use physically based environment lighting and appropriately filtered environment maps where supported. Align reflections with the visible sky and scene lighting. Tune roughness, metalness, and normal maps according to surface properties so reflective objects retain believable detail without making every surface glossy. Cache environment processing and avoid unnecessary real-time reflection captures.

4. **Increase shadow definition**
   Inspect the existing shadow-casting lights and prioritize the primary light. Fit its shadow coverage closely to the relevant gameplay area, then tune map resolution, filtering, bias, and normal bias to improve contact detail and edge quality. Minimize shimmering, shadow acne, detached shadows, and abrupt coverage transitions. Restrict shadow casting to objects that contribute meaningful visible detail.

5. **Enhance visible objects**
   Improve prominent objects through material refinement, texture filtering, normal detail, and selective render-mesh improvements where silhouettes appear coarse. Preserve the established art direction, object placement, and gameplay behavior. Keep visual changes separate from collision geometry, especially where meshes share geometry resources. Use existing level-of-detail, instancing, or asset optimization patterns where appropriate.

6. **Profile and optimize the result**
   Compare representative gameplay scenes against the baseline at 1080p. Inspect frame times, draw calls, triangle counts, and texture usage where available. Prioritize stable performance within the approximately 16.7 ms frame budget. Reduce expensive effects selectively while retaining the most visible improvements.

## Acceptance checks

- The sky has natural atmospheric depth and consistent lighting across gameplay views.
- Reflections correspond to the environment and vary realistically by material.
- Shadows show improved definition without distracting artifacts or instability.
- Prominent objects have visibly improved surface or silhouette detail.
- Camera configuration, movement, collision geometry, and gameplay behavior remain unchanged.
- Existing build and relevant tests pass without new rendering errors.
- Performance targets 60 FPS at 1080p on integrated graphics, with any verification limitations clearly reported.

## Deliverable

Implement the changes directly in the repository and preserve unrelated edits. Summarize the modified files, visual improvements, performance tradeoffs, and validation results. Include comparable before-and-after screenshots and measured performance when available. Identify the hardware and rendering resolution used for measurements, and disclose any unverified targets.
