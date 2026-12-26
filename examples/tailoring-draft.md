## Objective

Improve Promptcraft so that even a short request produces a detailed, actionable coding prompt tailored to the user's actual project. Let users describe their project once and reuse that context across requests. Generated prompts should explain what to change, where to investigate, which techniques to consider and how to verify the result. Preserve the existing two-panel interface, workflows and privacy guarantees. Implement the changes in the current HTML, CSS and JavaScript project without adding runtime dependencies.

## Implementation plan

1. **Inspect the existing generation workflow**

   Trace how Promptcraft collects user input, builds prompts, applies detail settings and handles offline generation and Codex mode. Locate the relevant HTML controls, CSS rules, JavaScript generation functions, persistence mechanisms and tests. Follow how refinement, comparison, history and attachments interact with generation. Identify shared logic and mode-specific behavior before editing. Use existing project conventions and avoid unrelated restructuring.

2. **Add reusable project context**

   Introduce a compact, editable project description within the existing input panel. Let users record relevant architecture, technologies, directory structure, actual filenames, conventions, constraints and verification commands in their own words. Provide a concise example or placeholder that demonstrates useful context without becoming part of generated prompts.

   Reuse the application's existing local persistence approach where appropriate. Make it clear when saved context is being applied and provide straightforward ways to edit, clear or temporarily exclude it. Restore saved context on subsequent visits. Handle empty descriptions, unavailable storage and older saved data gracefully. Keep one reusable description sufficient for this task without introducing unnecessary project management features.

3. **Combine project facts with each request**

   Build a consistent input representation for the current idea, reusable description, existing project and stack selections, notes, detail level, requested mode and permitted attachment context. Give explicit instructions in the current request precedence over conflicting saved preferences. Preserve concrete measurements, exclusions, filenames and other constraints exactly where relevant.

   Distinguish supplied facts from recommendations and unknowns. When project details are missing, direct the receiving coding agent to inspect relevant components and discover existing conventions. Never invent repository paths, dependencies, APIs, test commands, versions or numerical targets. Treat attachment content as reference material and preserve existing protections against instructions embedded in attachments.

4. **Make generated instructions technically useful**

   Improve the generation logic so short ideas expand into task-specific procedures ordered by dependency. Identify the intended outcome, likely areas of responsibility, implementation techniques, integration points, edge cases and observable verification steps. Explain why a technique fits when that helps the receiving agent make a decision.

   For example, a request to improve search should lead to investigation of input handling, filtering or querying, result rendering and empty states where applicable. Use supplied project details to narrow those instructions. Recommend debouncing or cancellation only when the actual search behavior warrants it. Apply equivalent reasoning to other request types without relying on a single generic checklist.

   Make higher detail settings add meaningful implementation guidance, tradeoffs, regression risks and rollback considerations. Remove repetitive advice and padded introductions. Respect requests limited to planning, reviewing or explaining. Preserve existing formatting options and the user's choice about including acceptance checks.

5. **Integrate both generation modes and existing workflows**

   Apply the improved context handling and specificity rules to offline generation and Codex mode using their existing architectures. Keep offline generation fully functional without network access or new runtime dependencies. Improve deterministic templates and selection logic where needed. Ensure Codex receives relevant context through the existing authorized mechanism.

   Check that refinement retains applicable project constraints and comparison remains meaningful. Preserve historical prompt text when saved project context changes. Keep attachment handling separate from reusable project storage and avoid silently retaining or transmitting attachment contents.

6. **Preserve the interface and verify regressions**

   Match the existing typography, spacing, colors and responsive behavior. Use a compact or collapsible context editor if necessary to keep the two-panel layout uncluttered. Support keyboard navigation, visible focus and accessible labels.

   Extend existing tests where available and run the project's established checks. Compare representative outputs before and after the change using identical inputs. Keep persistence changes backward compatible and isolate generation changes so they can be reverted without deleting existing history or unrelated user data.

## Acceptance checks

- A short request with saved project context produces specific implementation guidance grounded in the supplied technologies, filenames and constraints.
- The same request with different project descriptions produces meaningfully different technical instructions.
- Missing information results in targeted inspection instructions without fabricated project details.
- Saved context survives reloads and can be edited, excluded and cleared. Current request overrides take precedence.
- Higher detail settings improve technical substance without repetitive filler. Acceptance checks and task modes respect existing selections.
- Offline generation works without network access. Codex mode, refinement, comparison, history and attachment privacy retain their existing behavior.
- The two-panel interface remains usable at existing supported screen sizes, with no new runtime dependencies.

## Deliverable

Implement the changes directly in the repository and preserve unrelated work. Summarize the files changed, generation improvements and context persistence behavior. Include a concise before-and-after example using the same short request, report verification results and identify any untested behavior or remaining limitations.
