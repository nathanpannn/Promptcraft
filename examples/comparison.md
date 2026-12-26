# Same request, two projects

> Improve the sky and reflections

I ran that request through Promptcraft’s **In-depth** setting with two fictional profiles and no attachments. Both live prompts used the same settings. The figures below are targets supplied in the profiles, not performance measurements.

| Decision | [Reed Lake · Three.js](reed-lake.md) | [Frozen Fjord · Godot](frozen-fjord.md) |
| --- | --- | --- |
| Starting point | Trace how `src/world/sky.ts` feeds `src/water/LakeSurface.ts`. | Trace `res://coast/Fjord.tscn` and ownership of `res://lighting/FjordSky.tres` across scenes. |
| Problem | Highlights pop as the camera turns and the lake looks like a flat mirror. | The reflected ridge vanishes when the peaks leave the screen. |
| Technique | Align sun and reflection directions, filter surface normals and soften highlights at grazing angles. Reuse the sky lighting without per-frame cube captures. | Test whether reflections rely on screen-space data. Evaluate a ridge-inclusive probe and check for sliding. Isolate the fjord resource if the cave shares it. |
| Budget | Integrated graphics at 1080p, 60 FPS, about 16.7 ms per frame. | Windows at 1440p, 90 FPS, about 11.1 ms per frame. |
| How to verify | Pan through the brightest reflection on the dusk boathouse route. Confirm the canoe still handles the same. | Orbit the frozen pier, then enter the cave. Check ridge continuity, unchanged cave lighting and sled handling. |

## What changed in offline mode

In the earlier build, “Make the sky and lake reflections look more realistic” led to the same procedure in both engines. It suggested environment probes and screen-space reflections with an off-screen fallback. The updated Three.js plan checks environment filtering, reuse of prefiltered textures and browser GPU cost. The Godot plan checks the active rendering method, environment resources and reflection probe coverage. The tests exercise the same request across both stacks and check the implementation steps and acceptance criteria separately.

For a non-game example, choose **Catalog search · FastAPI**. Its [offline prompt](catalog-offline.md) focuses on duplicate results across pages, stable ordering and a p95 latency target.

## Reusing a previous prompt

Switch to **Original** to revisit the first text in a revision chain. To stop applying a profile, detach it in the builder. This does not delete past prompts. The profile library and prompt history use separate browser storage entries.
