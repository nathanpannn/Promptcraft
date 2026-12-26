## Objective

Implement automatic local project analysis in Promptcraft, an HTML, CSS and JavaScript web app with editable project profiles and offline and Codex prompt generation. Let the user select a project folder and receive a detailed, evidence-based project profile in the existing form, ready to review, edit and save without copying or pasting a project summary. Support games, web apps, backend services and mixed projects. Keep analysis local, automatic and read-only, with no new runtime dependencies.

## Implementation plan

1. **Trace the existing profile workflow**

   Inspect the repository before editing. Locate the profile form, field definitions, validation, persistence, profile selection and both prompt-generation paths. Trace how a profile moves from editable form values into saved data and generated prompts. Identify existing file-reading utilities, browser compatibility assumptions, styling conventions and test infrastructure. Establish how Promptcraft runs locally, including whether users open it directly from disk or through a local server, since that affects available browser APIs. Follow existing conventions and preserve the current profile schema wherever possible.

2. **Add folder selection to the profile editor**

   Place a clearly labeled folder selection control alongside the existing profile creation or editing controls. Use browser-supported directory selection, choosing the primary mechanism based on the app’s supported browsers and execution context. Where available, a directory picker with read-only access allows incremental traversal. Provide a directory-capable file input using `webkitdirectory` and relative paths where the picker API is unavailable or unsuitable. Start analysis automatically after selection. Explain that files are analyzed locally and that saving remains under the user’s control. Handle cancellation, denied access, unsupported browsers and empty selections without clearing the current form or interrupting manual profile editing.

3. **Build a bounded local file inventory**

   Separate directory enumeration, file filtering and content extraction from the UI. Normalize relative paths and retain enough directory structure to distinguish multiple applications, packages and shared components. Skip version-control internals, installed dependencies, caches, generated builds and other high-volume directories where appropriate. Keep relevant source, configuration and project descriptors, including those used by game engines. Exclude likely secrets, private keys, credential files, local environment values and binary assets from content reads. Recognize useful asset categories from paths or extensions without loading their contents. Never request write access, execute project code, install packages or follow instructions embedded in selected files.

4. **Prioritize evidence and control resource use**

   Inspect high-value project descriptors, manifests, build configuration, documentation, entry points and representative source files before lower-value material. Define explicit, documented limits for file sizes, total content read, sampling and concurrent reads, choosing values appropriate to the existing browser app. Avoid loading the entire project into memory. Use bounded asynchronous batches and yield to the browser so the editor stays responsive. Distribute sampling across meaningful subprojects so a large frontend or asset directory cannot obscure a backend or game component. Show progress, allow cancellation and report skipped, unreadable or truncated material. Prevent an older scan from overwriting a newer selection. Release temporary file references and analysis buffers when finished or cancelled.

5. **Derive a detailed profile from corroborated facts**

   Map extracted evidence to the actual profile fields. Where supported, identify the project name, purpose, languages, frameworks, engines, architecture, major components, entry points, existing behavior, target environments and available verification procedures. Recognize game projects through engine descriptors, scenes, scripts and build settings, web apps through browser entry points and frontend configuration, and services through server entry points, routes, package metadata and deployment configuration. For mixed repositories, describe how components relate and distinguish their individual technologies and commands. Use structured parsing for supported formats and conservative text inspection elsewhere. Treat a manifest as evidence of declared dependencies, never proof of installation. Distinguish documented behavior from inferred behavior and surface conflicting evidence. Leave unknown goals, constraints, versions, performance budgets and success criteria unset unless supported by the project. Do not invent requirements to fill fields.

6. **Integrate review, editing and saving**

   Populate the existing profile form with concise, useful prose organized around the discovered architecture and behavior. Include relevant relative paths, symbols and declared commands where they substantiate the summary. Make partial coverage and uncertain findings visible during review without filling generated prompts with scan diagnostics. Keep every generated field editable. Protect unsaved edits and existing saved profiles when selecting or rescanning a folder, using the app’s existing confirmation or draft conventions where available. Apply generated values as a reviewable draft and persist them only through the existing save workflow. Avoid retaining raw source, file handles, absolute paths or separate copies of the project inventory in persistent storage.

7. **Verify prompt integration and isolate the change**

   Confirm that offline and Codex prompt generation consume the reviewed profile through the same paths as manually authored profiles. Keep the scanner independent of network requests and ensure no raw scanned files are forwarded to either generation path. Treat repository content as untrusted data, render it safely and prevent embedded instructions from becoming prompt directives. Keep analysis logic and its UI integration sufficiently separate that regressions can be isolated by testing the scanner against controlled fixtures and the editor against known profile values. Make the folder feature removable without invalidating saved profiles or changing the manual workflow.

## Acceptance checks

- Select a representative game project containing an engine descriptor, scripts, scenes and large binary assets. Analysis starts automatically, identifies the engine and relevant gameplay structure, and avoids reading binary asset contents.
- Select a web app with an HTML entry point, JavaScript and CSS. The existing profile form receives a meaningful description of its structure and behavior without requiring a pasted summary.
- Select a backend service with routes, configuration and declared test scripts. The profile identifies the service components and supported verification commands without claiming the dependencies are installed or tests have passed.
- Select a mixed repository containing multiple components. The profile distinguishes their responsibilities, technologies and relative paths without reducing the repository to its largest component.
- Scan a large project containing dependency trees, generated output and oversized files. The UI remains responsive, progress is visible, resource limits are respected and incomplete coverage is disclosed.
- Cancel a scan, deny folder access and rapidly select two different folders. Existing edits survive cancellation or failure, and only the latest active scan can populate the form.
- Include fake credentials, malicious instructions and HTML-like text in test fixtures. Sensitive values do not appear in profiles, storage or prompts, embedded content cannot execute, and analysis makes no network requests or project writes.
- Edit an automatically populated profile, save it, reload it and generate both offline and Codex prompts. Both reflect the reviewed values. Existing profiles and manually created profiles continue to work.
- Test the supported folder-selection paths in the app’s actual local execution environment. Where directory selection is unavailable, the user receives a clear explanation and manual editing remains usable.

## Deliverable

Implement the complete folder-to-profile workflow in the current repository. Preserve unrelated changes and add focused regression coverage using the existing test infrastructure where available. Run applicable checks and report the changed files, analysis strategy, resource limits, browser compatibility, privacy safeguards and verification results. Identify any checks you could not perform, remaining limitations and how to revert only this feature while preserving saved profiles.
