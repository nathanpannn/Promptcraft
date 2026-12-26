## Objective

Improve product search

## Project context

- **Field Guide** Catalog queries combine category and price filters. Equal prices produce duplicate products across pages.
- Work with FastAPI. Confirm the installed version and use the existing project conventions.
- Target environment — Mobile catalog clients over a paginated API
- Relevant components — catalog/search.py and tests/test_catalog.py
- Project constraints — Keep the JSON response format and the public cursor contract unchanged.

## Implementation plan

1. **Map the service boundary**
   Start with `catalog/search.py`, `tests/test_catalog.py`. Confirm which parts own the requested behavior and follow their callers. Reproduce the described behavior with a representative input. Record the first point where the result diverges from the request.
2. **Keep search results consistent**
   In `catalog/search.py`, trace FastAPI query parameters and dependencies into the filtered data query. Validate sort and page inputs at the boundary. Use one filter definition for result rows and counts, with stable ordering for tied values. Check the generated query for selective and broad filters. Avoid triggering repeated relationship loads when serializing each row.
3. **Check paging and response compatibility**
   Use a fixture with tied sort values and enough matches for multiple pages. Follow the cursor or offset contract through the query and response. Choose a stable tie-breaker supported by the existing schema.
4. **Isolate regressions and preserve a fallback**
   Identify the caller or saved state most likely to break. Stage changes at its existing boundary and explain how to restore prior behavior without losing user data.

## Acceptance checks

- Run contract tests against representative success, failure and boundary cases.
- Exercise omitted, repeated and invalid query parameters through the route. Verify page boundaries, counts and the existing validation contract.
- Walk adjacent pages with the same filters. Confirm every expected item appears once and empty pages preserve the response shape.
- Confirm the project’s success criteria against the baseline. p95 latency below 250 ms for combined filters with stable ordering.
- Check the protected behavior before and after. Keep the JSON response format and the public cursor contract unchanged.
- Verify that the project supports this supplied check before using it. Run pytest tests/test_catalog.py and replay the mixed-filter sample.

## Deliverable

Implement the requested changes in the current project. Inspect the relevant code before editing and follow the existing conventions. Run the relevant checks. Summarize changed files, evidence of the result and any remaining limitations.
