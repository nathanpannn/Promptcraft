## Objective

Improve Promptcraft so that even a short request produces a detailed, actionable coding prompt tailored to the user's actual project. Let users describe projects once, save reusable profiles and switch between them. Generated prompts should explain what to change, where to investigate, which techniques fit and how to verify the result. Preserve the simple two-panel interface, existing workflows and privacy guarantees. Implement the changes in the current local HTML, CSS and JavaScript browser app without adding runtime dependencies.

## Implementation plan

1. **Inspect the existing generation workflow**

   Trace how Promptcraft collects browser inputs, builds prompts, applies detail settings and handles offline generation and Codex mode. Locate the relevant HTML controls, CSS rules, JavaScript functions, browser storage mechanisms and tests. Follow how refinement, comparison, history and attachments interact with generation. Capture representative outputs before editing. Follow existing conventions and avoid unrelated restructuring.

2. **Add reusable local project profiles**

   Introduce a compact, editable profile selector and project description within the existing input panel. Let users create, name, select, edit and delete profiles, temporarily exclude project context and generate without a profile. Clearly indicate which profile is active.

   Support freeform descriptions covering architecture, technologies, target platforms, directory structure, actual filenames, conventions, performance constraints and verification commands. Offer optional, dismissible guidance about missing information that would improve the current prompt. Use helpful examples without inserting example facts into generated output or requiring users to complete a questionnaire.

   Reuse existing local browser persistence where appropriate. Restore profiles and the active selection on reload. Handle unavailable storage, malformed records, older saved data and deletion of the active profile gracefully. Keep unsaved editing usable when persistence fails. Avoid adding accounts, cloud storage or a backend.

3. **Resolve project context consistently**

   Combine the current idea, active profile, project and stack selections, notes, detail level, requested mode and permitted attachment context. Give explicit current instructions precedence over conflicting saved preferences. Preserve relevant measurements, exclusions, filenames and constraints.

   Rebuild generation inputs when profiles change so previously selected project facts cannot leak into another request. Distinguish supplied facts from recommendations and unknowns. Direct the receiving agent to inspect missing details without inventing paths, dependencies, APIs, commands, versions or numerical targets. Treat attachments as untrusted reference material and keep their contents separate from profile storage.

4. **Make generation technically specific at each depth**

   Improve offline templates and selection logic to connect request intent with supplied technologies, platform constraints and relevant implementation techniques. Apply equivalent guidance to Codex mode through its existing authorized mechanism. Keep offline generation fully functional without network access.

   Give existing detail levels distinct purposes. At the shortest level, identify the outcome, relevant investigation and essential checks. At intermediate depth, add ordered implementation steps, integration points and edge cases. At the highest depth, explain technique selection, alternatives, performance tradeoffs, regression risks and rollback. Adapt these distinctions to the existing controls without padding output.

   For visual requests, address art direction, rendering techniques, artifacts and performance. For search improvements, investigate input handling, filtering or querying, result rendering and empty states. Recommend debouncing or cancellation only when warranted. Apply similar reasoning across other application tasks. Preserve formatting options, optional acceptance checks and requests limited to planning, reviewing or explaining.

5. **Test contrasting projects side by side**

   Create two temporary test profiles for a lightweight Three.js browser game and a Godot desktop game. Generate prompts using the identical request “Improve the sky and reflections” with matching settings. Compare the outputs side by side.

   The Three.js prompt should investigate the existing renderer, sky representation, environment maps and material response. Consider economical environment lighting, reflection update costs and browser GPU limitations. Check browser responsiveness, reflection consistency and visible seams.

   The Godot prompt should inspect the scene environment, sky resources, rendering method and reflective materials. Evaluate reflection probes or screen-space reflections where supported. Check probe coverage, off-screen reflection artifacts and desktop rendering performance. Require version and renderer discovery before recommending dependent features. Verify neither output inherits the other project's terminology, filenames or constraints.

6. **Preserve workflows and verify regressions**

   Match existing typography, spacing, colors and responsive behavior. Keep profile controls compact or collapsible, with accessible labels, keyboard navigation and visible focus. Ensure refinement retains applicable constraints, comparison remains meaningful and profile edits leave historical prompt text unchanged.

   Extend existing tests where available and run established checks. Include a non-game example and exercise profile switching, reloads and storage failures. Keep persistence backward compatible and isolate generation changes so they can be reverted without deleting history or unrelated user data.

## Acceptance checks

- Identical sky and reflection requests produce demonstrably different, technically appropriate implementation steps and verification checks for both test profiles, with no cross-project leakage.
- A short non-game request produces equally relevant guidance grounded in supplied project facts.
- Missing context triggers optional guidance and targeted inspection instructions without fabricated details.
- Profiles survive reloads and can be switched, edited, excluded and deleted. Current instructions take precedence.
- Increasing depth adds technical substance without repetitive filler. Task modes and acceptance-check preferences remain effective.
- Offline generation, Codex mode, refinement, comparison, history, attachment privacy and the responsive two-panel interface retain their existing behavior. No runtime dependencies are added.

## Deliverable

Implement the changes directly in the repository and preserve unrelated work. Summarize changed files, profile persistence and generation improvements. Include a concise before-and-after example and the side-by-side Three.js and Godot results highlighting different implementation choices and checks. Report verification results, rollback considerations and any untested behavior or remaining limitations.
