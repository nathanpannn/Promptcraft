## Objective

Implement an iterative prompt refinement workflow in Promptcraft. Let users give follow-up feedback on a generated prompt, preserve the parts they like, compare revisions and return to the original. Clearly indicate when a prompt is out of date because its inputs have changed. Keep the workflow simple, preserve the existing design and privacy guarantees, and support both Codex and offline modes without adding runtime dependencies.

## Implementation plan

1. **Inspect the existing workflow**

   Trace the HTML, CSS and JavaScript responsible for input collection, prompt generation, output rendering, copying, cancellation and error handling. Identify how Codex and offline generation differ, which inputs affect the result, how attachments are processed, and what state is retained or persisted. Read relevant project instructions, privacy documentation and tests. Follow existing conventions and reuse the current generation and UI infrastructure.

2. **Model the original and its revisions**

   Treat a successful initial generation as the original prompt in a revision history. Associate each successful refinement with the prompt it was based on, the feedback and the relevant generation context. Track the selected revision separately from pending work. Preserve the original verbatim and allow users to refine an earlier revision without silently discarding later ones. Keep history within the existing privacy and retention boundaries. Avoid duplicating sensitive attachment contents or introducing new persistent storage. Establish clear behavior for fresh generation and reset using existing project conventions.

3. **Detect changes to generation inputs**

   Capture a comparable snapshot of the effective inputs used to produce each result. Reuse existing input normalization where appropriate and account for relevant settings, generation mode and attachment changes, including replacement with a similarly named file. Exclude incidental UI state and the follow-up feedback field. Compare the selected revision’s context with current inputs and show a concise, accessible out-of-date notice when they differ. Clear the notice when the inputs match again. Make the choice between refining the displayed prompt and generating from changed inputs explicit so users never unknowingly mix contexts.

4. **Implement context-aware refinement**

   In Codex mode, pass the selected prompt, the new feedback and the necessary original task context through the existing authorized generation path. Request a complete revised prompt that preserves unaffected requirements, explicit exclusions, measurements and useful wording. Apply feedback to the selected revision, including its accumulated changes. Keep source material separate from instructions and preserve existing protections against untrusted attachment content. Avoid sending unnecessary history or additional private data. In offline mode, extend the existing local generation logic to incorporate feedback meaningfully while retaining the selected prompt’s constraints. Keep processing local and communicate any limitations honestly.

5. **Add lightweight refinement and comparison controls**

   Place a compact feedback field and a clear refinement action near the generated output. Use an example such as “make it work on a mid-range laptop and keep the sky realistic”. Provide straightforward revision navigation, an obvious way to restore the original and a comparison view that makes changes easy to inspect. Reuse existing typography, spacing, colors and responsive patterns. Prefer a simple readable comparison over expensive diff processing for long prompts. Render prompt text safely, support keyboard navigation and visible focus, and ensure copying always uses the selected clean prompt without comparison markup or status text.

6. **Protect work during asynchronous operations**

   Integrate refinement with existing loading and cancellation behavior. Prevent empty submissions and accidental duplicate requests. Capture the intended revision and context when work begins. Invalidate obsolete operations on cancellation, reset or superseding requests, and guard against late completions even when the underlying operation cannot be aborted. Handle input edits and revision switches during generation without silently replacing the user’s selection or presenting an outdated result as current. Preserve the last successful prompt, history and recoverable feedback on failure or cancellation.

7. **Test and isolate the changes**

   Extend the existing test suite using its current tooling. Cover context construction, offline behavior, revision selection, stale detection and asynchronous races with controlled delayed responses. If automated UI coverage is unavailable, document reproducible manual checks. Run relevant existing tests and verify the original generation workflow. Keep changes localized so refinement can be reverted without altering existing generation behavior or requiring a storage migration. Preserve unrelated working-tree changes.

## Acceptance checks

- Generate a prompt, refine it twice and verify that unaffected constraints and earlier accepted changes survive.
- Compare revisions, restore the exact original and refine an earlier revision without losing access to subsequent results.
- Change a relevant input or attachment and confirm the selected prompt becomes visibly out of date. Restore matching inputs and confirm the notice clears.
- Verify that follow-up typing alone does not mark the prompt stale.
- Cancel a refinement and simulate a delayed response, failure, reset and overlapping requests. Confirm obsolete results cannot overwrite current work or create unintended revisions.
- Verify both generation modes, including offline refinement with network access unavailable. Confirm no new runtime dependencies, data transfers or persistence beyond existing privacy guarantees.
- Check keyboard operation, narrow-screen layouts, long prompts, copying and existing generation and reset behavior.

## Deliverable

Implement the changes in the current repository. Summarize the modified areas, revision and stale-state behavior, and any limitations of offline refinement. Report the tests and manual checks performed, their results, any remaining verification gaps and how to roll back the feature safely.
