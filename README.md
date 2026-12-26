# Promptcraft

Turn a short idea into a detailed prompt for the Codex session working on your project. Scan a folder to find the relevant files and technologies, refine the plan and compare versions before handing it off.

**[Latest Windows x64 release](https://github.com/nathanpannn/Promptcraft/releases/latest)** · **[Try it in your browser](https://nathanpannn.github.io/Promptcraft/)** · **[Download offline HTML](https://github.com/nathanpannn/Promptcraft/releases/latest/download/Promptcraft.html)** · [Build status](https://github.com/nathanpannn/Promptcraft/actions/workflows/release.yml)

![Promptcraft turning a request for better sky, reflections and shadows into an implementation plan](Preview.png)

## Open the app

**Windows** — Extract the entire release ZIP and double-click **Promptcraft.exe**. This unsigned build includes Node.js. Keep the launcher, `server.cjs`, `runtime` and `public` together. The launcher opens a local app window in Microsoft Edge or your default browser. For AI generation, use a signed-in Codex CLI or [configure an API key](#use-an-openai-compatible-api). The local server stops after ten minutes without a connected window.

**Browser** — Use the [web app](https://nathanpannn.github.io/Promptcraft/) or save and open **Promptcraft.html**. Both include folder scanning, reusable profiles, the local generator and revision history. They work without a Codex account. For private projects, use the downloaded version or local server. Browser storage is shared with other pages on the same origin. Each edition can have a separate history.

**From source** — With Node.js 20 or newer installed, run `node server.cjs` or double-click **Start Promptcraft.cmd**. Open [Promptcraft](http://127.0.0.1:47321) and keep the console open while you use it. The app has no runtime npm dependencies. For offline use, open [public/index.html](public/index.html) directly.

## Use an OpenAI-compatible API

1. Open **Settings → API**. Enter the provider’s **Base URL**, including the version path if needed. The OpenAI default is `https://api.openai.com/v1`. Use HTTPS, or HTTP for a local server on `localhost` or `127.0.0.1`.
2. Choose **Responses API** (`/responses`) or **Chat Completions** (`/chat/completions`). Enter a model ID your key can access. The editable default is [gpt-4.1-mini](https://developers.openai.com/api/docs/models/gpt-4.1-mini).
3. Paste the **API key** without a `Bearer` prefix and click **Done**. Verify the host and model above **Generate prompt**. Only **Generate** and **Refine** call the provider. Usage may incur charges.

Promptcraft remembers the URL, format and model in browser storage. Put credentials only in the key field. The key stays in memory for this tab. Reloading, closing the tab, switching generators or choosing **Forget key** clears it. Changing the URL requires entering a key again.

Use a trusted device and provider. The Windows and local server editions route API requests through your machine. The website and HTML file send requests directly from the browser, which exposes the key to that browser environment and requires the provider to allow cross-origin requests (CORS). Prefer the local app, especially with sensitive data. Review [OpenAI’s API key safety guidance](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety).

## Windows updates

**Coming from v1.0.0?** Download the [latest Windows ZIP](https://github.com/nathanpannn/Promptcraft/releases/latest) once and extract it to a new folder. Close the old windows and allow the previous local server up to ten minutes to stop. Open the new **Promptcraft.exe** and keep using that file or its shortcut. The desktop window title and Settings show the running version. Open Settings for a link to its release notes.

The launcher checks this repository’s latest stable release at startup. When a newer Windows package is available, installation starts after five seconds. Choose **Update and open** to start right away or **Use current version** to skip. You can also cancel during the download. A slow or unavailable GitHub connection leaves the current app usable. No GitHub login is required.

The launcher verifies the expected GitHub repository, release and publisher, the ZIP size and SHA-256 digest, and the product version inside the ZIP. It tests startup before switching. The Windows package is unsigned and relies on the integrity of the GitHub release account. Only the public release lookup and package download go to GitHub. Project files, prompts and Codex credentials are excluded.

Verified versions are kept in `%LOCALAPPDATA%\Promptcraft\Updates`, separate from browser history and profiles. The launcher checks the installed files using a Windows-protected record. It keeps the two most recent verified copies and falls back to the original download if needed. Keep using the same browser profile and port to retain your work.

Hold **Shift** while starting the original launcher to bypass updates. If another version is running, close its windows and allow the local server to stop first. Running as administrator also bypasses updates. To reset only the update cache, close Promptcraft and rename the **Updates** folder. Direct Node.js launches skip the updater. Reload the web app or download a fresh copy of the standalone HTML for updates.

## Create a prompt

1. Click **New prompt** to start with a blank form, or adapt one of the examples.
2. Describe the change. Choose **Scan folder** for an automatic project profile, or enter your own details under **Project profile**. You can also work without a profile.
3. Use **Attach context** to provide a README, manifest or source file. The app accepts up to five UTF-8 text files totaling 48,000 characters. Leave out credentials and private material.
4. Choose **In-depth** for a detailed plan. In **Advanced options**, add constraints such as supported hardware, performance targets or files to leave alone. Choose whether the receiving agent should implement the work, plan only or review only.
5. Click **Generate prompt** or press **Ctrl + Enter**. Scroll through the result, edit the Markdown, then use **Copy prompt** and paste into the Codex session that has your project open. You can also download a Markdown file or bookmark the result.

For example, add this context to the graphics idea to narrow the plan.

> My scene uses Three.js and runs in a browser on integrated graphics. Make the lake reflect the sky at sunset. Keep frame time below 16.7 ms at 1080p on the target laptop. Keep the camera controls and collision meshes unchanged.

## Build a profile from a folder

1. Click **Scan folder** beside **Project profile**, then choose the project root. You can also use **Select folder** inside the editor. Edge and Chrome can give Promptcraft read-only access. The fallback folder input may use the word “Upload” in a browser dialog. Promptcraft reads those files on your device.
2. Review the completed draft. Expand **Scan details** to see supporting paths, exclusions and coverage. Type an idea before scanning to prioritize related components. For example, “improve the sky and reflections” gives sky, water and reflection files priority in the profile.
3. Edit any field, then select **Save & use** for future prompts or **Use without saving** for the current draft. Promptcraft keeps your idea and clears previous task notes and attachments when you apply a scan. Add any task-specific context afterward.

**Cancel** stops an active scan. **Undo scan** restores the preceding draft. **Rescan** reads the same directory again while the editor has a browser directory handle. It updates detected fields and retains changes you made to that scan. After closing the editor, or with the fallback input, select the folder again to create a fresh draft. A matching name offers **Update & use** or **Save as a separate project**. Review manual edits before updating a saved profile.

The scanner uses filenames, declarations, known source patterns and tightly limited documentation matches. It recognizes common game engines, web frameworks, services, build settings, languages, relative imports, scenes, routing, checks and explicit targets. It can miss custom arrangements or infer the wrong primary technology in a mixed repository. Verify the main project type and any commands. A blank field means the scanner found no supported evidence. It does not run the code or test suite.

Analysis stays in the browser. Only reviewed profile fields, including selected relative paths, reach Codex or your API provider when you generate online. Raw scanned files, absolute paths, scan reports and folder handles are excluded. Explicit **Attach context** uploads are separate. Sensitive filenames, hidden directories, dependencies, build output and caches are filtered. Media and binary game resources are counted by filename only. These filters cannot identify every sensitive name. Review the draft before using it.

Each scan considers up to 24,000 entries, 18 nested folders and 160 text samples. Six reads can run together. The first 48,000 bytes of each manifest, configuration, documentation or HTML file and 12,288 bytes of other source files are eligible, with a 3 MiB total cap. A folder input may enumerate the whole selection before Promptcraft receives it. If a scan is incomplete, select a smaller project folder.

## Tailor a prompt to a project

Open **Examples** and choose **Browser lake · Three.js**, then **Desktop lake · Godot**. Both use the same request and distinct example profiles. Previews run locally. Click **Generate prompt** for a new result with your selected generator.

For your own work, start with **New prompt**. Enter a short request, then open **Project profile**. Add the project name, type, technology, current behavior, files, target platform, constraints and verification steps. The fields are optional. Saving requires a name.

**Import from Codex** is an optional alternative for a project already open in a separate Codex session. Click **Copy request**, paste it into that session and bring its JSON reply back here. The request includes your current idea and asks the session to inspect relevant code without editing. Use **Review details** to check the fields before applying them. Folder scanning requires no copying or pasting.

**Save & use** stores a profile in this browser and restores it with new prompts and on reload. Choose **New profile** in the selector to create a separate project. You can also use unsaved details for one draft. The × beside a profile removes it from the builder. Changing projects clears draft attachments and per-task constraints. You can delete a saved profile in the editor. Existing prompt history retains its own copy of the project details, so remove those entries separately if needed.

**Concise** prioritizes the starting point and essential checks. **Detailed** adds implementation choices, integration and edge cases. **In-depth** expands on tradeoffs, failure modes, performance and rollback. Current requirements take precedence over profile defaults in Codex mode. Keep profiles up to date, particularly when using offline templates.

## Refine a prompt

Click **Refine** below the result and describe just the change you want. For example, try “Keep the sky realistic at sunset and make reflections work when an object leaves the screen.” Press **Ctrl + Enter** or click **Refine prompt**. Codex or the selected API provider gets the displayed prompt, your feedback, the original idea and settings, and matching attached context. The rest of the revision history stays in the browser. Local mode appends requirements and relevant suggestions to the existing draft.

Use the version selector to revisit any draft. **Compare** shows removed and added lines. For a large rewrite, the comparison may show the entire changed passage together. **Copy prompt** and **Download** always use the selected version’s clean Markdown. **Original** restores the first draft without deleting newer ones. Both manual edits and refinements create a new version. Refine any earlier version to try another direction.

Changing the idea, settings or files brings up a warning. Use **Generate prompt** to start from the changed form. **Refine** continues from the selected version and its original inputs. To reuse a file from history, reattach the same file with the same content. Unverified or missing files are omitted. If the prompt predates file verification, use **Generate prompt** to include reattached files.

If you cancel or a request fails, the last good version remains available and the feedback stays in the open window. Download important versions before deleting an entry or clearing browser storage. Deleting a saved prompt removes all its revisions.

## Worked examples

- [Folder scan plan](examples/folder-plan.md) guided local folder analysis. See the [example scanned profile](examples/folder-profile.png).

- [Second improvement plan](examples/tailoring-plan.md) guided project profiles and the depth controls.
- [Side-by-side comparison](examples/comparison.md) shows the [Three.js](examples/reed-lake.md) and [Godot](examples/frozen-fjord.md) live prompts.

- [Promptcraft’s improvement plan](examples/improve-promptcraft.md) guided the addition of revisions and comparisons.
- [Original graphics prompt](examples/graphics.md) uses Three.js, integrated graphics and a 60 FPS target at 1080p as example constraints.
- [Revised graphics prompt](examples/graphics-refined.md) adds sunset lighting and reflections for off-screen objects while retaining the constraints.

## How generation works

**Codex** uses the signed-in Codex CLI when available. Generating a prompt sends the idea, settings, applied profile and attached text through that account, using its allowance. The CLI runs in a temporary directory in read-only, ephemeral mode with shell tools, plugins, apps, web search and subagents disabled. Folder scanning runs separately in the browser. The receiving agent only sees the prompt you give it.

**API** uses the [provider you configure](#use-an-openai-compatible-api). It sends the prompt-writing instructions, idea, constraints, applied profile and explicit text attachments to that provider. The provider’s own data policies apply. Check its terms before sending private information.

**Local** works offline with rules and templates. It inspects supported manifests for known dependencies, version constraints, renderer settings and validation script names. It never runs scripts. The declared version may differ from the installed version. Use the stack selector to override automatic detection. A failed Codex or API request offers an explicit local retry.

The server listens only on 127.0.0.1. History and bookmarks use browser storage. The app keeps up to 40 unsaved history items, plus bookmarks. Attached files are omitted from storage. The idea, constraints, prompts, revisions and feedback can contain project details. The app stores file names and content fingerprints to verify reattachments. Turn off history or clear unsaved items in Settings.

If the launcher cannot find Codex, sign in to the CLI and reopen the app. You can set the environment variable `PROMPTCRAFT_CODEX` to the full path of the Codex executable. Use `PROMPTCRAFT_PORT` for an alternate port if the default is occupied.

## Automatic releases

Once an app or packaging change reaches `main`, [Publish Promptcraft](https://github.com/nathanpannn/Promptcraft/actions/workflows/release.yml) chooses the next patch version from the stable Git tags. It tests the app on Windows, stamps the version into the launcher, server and guide, and verifies the packaged ZIP with the desktop updater. The tests use a simulated Codex connection. No account credentials are needed.

The workflow checks each GitHub upload against its SHA-256 digest before publishing a stable release. It ships the Windows ZIP, offline HTML and checksums together, then deploys that same HTML to GitHub Pages. Windows v1.1.0 and newer pick up the release on startup.

Documentation, examples and test-only edits skip publication. A burst of pushes can share one release. Each run compares the latest commit with the last stable tag, so the release includes any earlier changes still waiting to ship. A superseded build cannot replace a newer release.

If a job fails, open the run in Actions and rerun the failed jobs. A retry can resume the workflow’s own unpublished draft. To retry the current branch manually, choose **Run workflow** on `main`. A commit with a stable tag will not receive a second version. For a failed Pages deployment, rerun the Pages job from the original release run.

## Development

- Run `npm ci --ignore-scripts` to install the locked browser test tools. Chrome must be available. These dependencies are only used during development.
- Run `node release/browser.cjs` to regenerate the single-file Pages preview at `docs/index.html` and the identical offline download at `dist/Promptcraft.html`. Both are local build outputs.
- Run `.\release\build.ps1` in PowerShell on Windows x64 to build the portable ZIP, browser file and checksums in `dist`. The script uses the .NET Framework C# compiler, checks the pinned Node.js executable and license, and runs the launcher startup check. It downloads the official runtime or notices if necessary.
- Run `node tests/release.cjs` with Playwright and Chrome after building to test the standalone file and a locally served copy of the Pages site.

- Run `npm test` for unit tests, including the release planner and publisher. Run `npm run test:browser` after building the browser files for all five browser suites.
- Run `node tests/revisions.cjs` with Playwright and Chrome for offline and controlled revision tests.
- Run `node tests/api.cjs` after generating the browser build to test both API formats, key handling, project context and errors against a local mock provider.
- Run `node tests/profiles.cjs` with Playwright and Chrome for project management, import, privacy, storage failures and revision isolation.
- Run `node tests/folders.cjs` with Playwright and Chrome for the folder input, browser directory handles, cancellation, rescan, local file mode, isolated Codex requests and a local scan of Promptcraft itself.
- Run `node tests/live.cjs --folders` to generate and refine the folder improvement plan with your Codex allowance. It sends a feature request and the generated draft and replaces the associated example Markdown files. It does not send a folder.
- Run `node tests/live.cjs --tailor` for a fresh two-step improvement plan or `node tests/live.cjs --projects` for the two example game prompts. Both commands use the signed-in Codex allowance, send only example text and replace their associated files in examples.
- The optional commands `node tests/live.cjs --improve` and `node tests/live.cjs --graphics` use your signed-in Codex allowance and replace the corresponding sample Markdown files. They send test ideas, settings and the generated graphics draft for refinement. No source files are attached.
- Run `node tests/browser.cjs` with Playwright and Chrome available for an end-to-end browser test. It uses a simulated child process for the Codex response, including cancellation and error paths.
- Run `node server.cjs --check` or `Promptcraft.exe --check` to check startup without opening a window.
- Run `.\tests\updates.ps1` after building the Windows ZIP to test metadata filtering, download verification, version checks, startup failures, offline reuse and changed files. Add `-Live` to test the current public GitHub package in an isolated folder.
- A local Windows build uses the exact tag on a released checkout or the next patch number on an unreleased checkout. Run `git fetch --tags` first. An explicit `-Version X.Y.Z` also works when building a source archive without Git metadata.
- Write descriptive commit subjects for the automatically generated notes. For a curated announcement, include `release/vX.Y.Z.md` for the next version. The workflow uses its built-in GitHub token and needs no personal token or manual tag.

The [landscape](public/dawn.png) uses the built-in imagegen tool. See [ARTWORK.md](ARTWORK.md) for the generation prompt. Inter is bundled under its [SIL Open Font License](public/Inter-LICENSE.txt).
