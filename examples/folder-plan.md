## Objective

Implement automatic local project analysis in Promptcraft, an HTML, CSS and JavaScript web app with editable project profiles and offline and Codex prompt generation. Let the user select a project folder in the browser and receive a detailed, evidence-based profile in the existing form, ready to review, edit and save without copying or pasting a project summary. Support games, web apps, backend services and mixed projects. Provide a folder picker with a fallback, visible progress, cancellation and safe rescanning. Keep analysis local, automatic and read-only, with no new runtime dependencies. Preserve existing profiles and prevent raw project files, local filesystem paths and information from other projects from reaching a model.

## Implementation plan

1. **Trace the existing profile workflow**

   Inspect the repository before editing. Locate the profile form, field definitions, validation, persistence, profile selection and both prompt-generation paths. Trace how editable values become saved profiles and model-bound requests. Identify existing file-reading utilities, browser compatibility assumptions, styling conventions and test infrastructure. Establish whether Promptcraft runs directly from disk or through a local server, since that affects browser API availability. Follow existing conventions and preserve the current profile schema wherever possible.

2. **Add an in-browser folder picker and fallback**

   Place a clearly labeled “Select project folder” control alongside the existing profile editor. Feature-detect `window.showDirectoryPicker` and invoke it directly from a user gesture with `{ mode: "read" }` where supported and permitted. Traverse the returned directory handle asynchronously. Provide an `<input type="file" webkitdirectory multiple>` fallback using `File.webkitRelativePath` when the picker is unavailable or unsuitable. Make the fallback accessible if the primary picker fails because of browser restrictions. Reset the input value after capturing the selection so users can select the same folder again. Start analysis automatically after selection. Explain local processing and manual saving. Handle dismissal, denied access, empty folders and unsupported browsers without clearing the form or disrupting manual editing.

3. **Build a bounded, private file inventory**

   Separate directory enumeration, filtering and content extraction from the UI. Adapt both selection mechanisms to a common representation containing normalized project-relative paths, file metadata and deferred content access. Strip the selected root prefix consistently and reject paths that escape the root. Preserve actual nested paths and filename casing. Prune version-control internals, installed dependencies, caches and generated output during traversal where possible. Filter equivalent entries from fallback selections before reading contents. Retain relevant source, configuration, documentation and game descriptors. Exclude likely secrets, private keys, credential files, local environment values and binary assets from content reads. Recognize asset categories from extensions and locations. Never request write access, execute selected project code, install packages or follow embedded instructions.

4. **Implement progress, cancellation and resource limits**

   Give each scan its own identifier, cancellation state and temporary data. Use `AbortController` where supported by the operation and check cancellation between directory entries, read batches and parsing stages. Guard every asynchronous UI update and final result against stale scan identifiers, including reads that cannot be interrupted. Show an indeterminate discovery phase with a running file count, then completed and total candidate counts when known. Provide an accessible progress indicator, status text and a working Cancel control throughout analysis.

   Define and document limits for inventory size, individual reads, total bytes, sample counts and concurrency appropriate to this browser app. Use bounded batches, selective `File.slice()` reads where useful and regular yields to the browser. Prioritize descriptors, manifests, configuration, documentation and entry points, then sample representative source across subprojects. Report skipped, unreadable and truncated material. Release handles, buffers and temporary inventories after completion, cancellation or failure.

5. **Extract stack, architecture and verification evidence**

   Parse supported structured formats safely and inspect other text conservatively. Identify languages, frameworks, engines, runtimes and versions from declarations, lockfiles, toolchain configuration and engine metadata. Distinguish declared ranges, resolved versions and documented requirements. Never claim installed versions from repository files alone.

   Trace actual entry points, imports, routes, scenes, scripts, build configuration and component boundaries. Use real relative paths and observed symbols to explain architecture and existing behavior. Recognize games through engine descriptors and scene organization, web apps through browser entry points and frontend configuration, and services through server startup, routes and deployment files. For mixed repositories, associate technologies, tests and commands with their owning components and explain relationships supported by evidence.

   Identify test directories, test runners, declared scripts, documented verification procedures, target platforms, browser support and coding conventions where available. Check documentation against configuration and source. Distinguish documented facts, reasonable inferences, conflicts and unknowns. Leave unsupported goals, constraints, versions, performance budgets and success criteria unset. Never manufacture commands, paths or requirements.

6. **Integrate review, saving and isolated rescanning**

   Map findings to the existing editable profile fields. Present concise prose with supporting relative paths and evidence where useful. Surface uncertainty and incomplete coverage separately from the profile text used for prompt generation. Apply results as a reviewable draft and persist them only through the existing save workflow. Protect unsaved edits using existing confirmation or draft conventions.

   Provide a rescan action that reuses the current selection only while available and requests reselection when necessary. Build each result from fresh evidence. Clear obsolete generated findings when files disappear and prevent findings from a previous project from filling unknown fields in another. Keep deliberate user edits distinguishable from generated values when reconciling a rescan. Invalidate pending results when the active profile changes. Never silently overwrite a saved profile or persist raw source, directory handles, absolute paths or project inventories.

7. **Protect prompt generation and isolate regressions**

   Keep scanning independent of network requests. Render untrusted filenames and extracted text safely. Extract factual summaries without copying arbitrary instructions or source excerpts into prompts. Preserve useful repository-relative references while excluding machine-specific filesystem paths, selected root locations, raw files, credentials and scan diagnostics from model-bound data. Inspect the actual Codex request construction to enforce this boundary before transmission. Ensure both generation paths use only the intended reviewed profile through existing workflows. Keep scanner logic separate from editor integration so fixture tests can isolate extraction failures and the feature can be reverted without invalidating saved profiles.

## Acceptance checks

- Open Promptcraft in its supported local execution environment. Select a folder through `showDirectoryPicker` and confirm analysis starts automatically with read-only access. Exercise the directory-input fallback with the picker unavailable and confirm equivalent findings and correctly normalized paths.
- Dismiss the picker, deny access, select an empty folder and simulate unavailable directory support. Each case leaves existing edits intact, provides appropriate feedback and keeps manual editing usable.
- Select a game project containing engine metadata, scripts, scenes and large binary assets. Confirm the engine, supported version evidence and gameplay structure appear without reading binary contents.
- Select a web app and a backend service with known entry points, version declarations, tests, documented targets and conventions. Compare populated values against actual files. Confirm version ranges remain distinguishable from resolved versions and declared tests are never described as passing.
- Scan a mixed repository with a large frontend and smaller service or game component. Confirm each component has accurate relative paths, responsibilities, technologies and applicable verification commands. Missing or conflicting evidence remains visibly uncertain.
- Scan a large fixture containing dependency trees, generated output, oversized files and unreadable entries. Verify progress updates during discovery and reading, responsive editing, enforced resource limits and disclosed incomplete coverage. Cancel during each phase and confirm no late result populates the form.
- Scan project A, immediately select project B and switch saved profiles while analysis is pending. Use distinctive filenames and technologies to confirm no stale findings appear in another draft, saved profile or generated prompt. Remove a previously detected component and rescan the same folder to confirm obsolete findings disappear without silently losing manual edits.
- Include fake credentials, absolute filesystem paths, malicious instructions and HTML-like text in fixtures. Inspect rendered output, persistent storage and intercepted model-bound requests. Confirm no sensitive values, raw files or machine-local paths leak, embedded content cannot execute, and scanning causes no network requests or project writes.
- Edit an automatically populated profile, save it, reload it and generate both offline and Codex prompts. Confirm both reflect the reviewed values. Verify pre-existing saved profiles and manually created profiles still load, edit, save and generate prompts correctly.

## Deliverable

Implement the complete folder-to-profile workflow in the current repository. Preserve unrelated changes and add focused regression coverage using the existing test infrastructure where available. Run applicable checks and report changed files, extraction strategy, resource limits, browser compatibility, cancellation behavior, rescan isolation, privacy safeguards and verification results. Identify any checks you could not perform, remaining limitations and how to revert only this feature while preserving saved profiles.
