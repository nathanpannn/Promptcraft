/* Offline guidance for topics already selected by the planner.
   Each entry contains a short action, a detailed action, an in-depth tradeoff and a check. */
const Techniques=(()=>{
  const sky='Sky and atmosphere', reflections='Realistic reflections', shadows='Higher-detail shadows';
  const objects='Object and material detail', lighting='Lighting and exposure';
  const speed='Measure and remove bottlenecks', search='Keep search results consistent';
  const layout='Establish a clear visual hierarchy', metrics='Clarify the data hierarchy';
  const responsive='Adapt to smaller screens', contract='Preserve the service contract';
  const recipes={
    'Three.js':{
      [sky]:[
        'Inspect scene.background and any sky mesh, then align the visible sun and horizon haze with the scene.',
        'For a texture, check its mapping and color space. For a shader, share sun direction and atmospheric parameters with the scene light.',
        'Keep the sky centered when the camera moves. Separate display exposure from the sky radiance so rotating toward the sun does not bleach the horizon.',
        'Rotate through the texture seam, then translate the camera. Check for color banding, horizon drift or an offset sun.'
      ],
      [reflections]:[
        'Trace scene.environment and material overrides, then tune roughness against a filtered environment map.',
        'Check whether the renderer already prefilters the source. If manual processing is needed, reuse a PMREMGenerator output and release superseded render targets.',
        'For local moving detail, evaluate a selectively refreshed CubeCamera capture. Hide the reflecting mesh during capture and keep a stable fallback if the extra passes are too costly.',
        'Pan until a landmark goes off-screen. Verify reflected detail on glossy and rough surfaces and check texture counts after scene reloads.'
      ],
      [shadows]:[
        'Inspect the renderer shadow map and fit the primary light’s shadow camera to the useful caster and receiver area.',
        'For a directional light, tighten the orthographic bounds and depth range before increasing map size. Tune bias and normalBias against thin contact edges.',
        'If the frustum follows the player, stabilize movement in shadow texel increments. Avoid updating static shadows until the light or a contributing mesh changes.',
        'Walk a slow diagonal path past a small caster and across the frustum edge. Check for crawling edges, missing shadows or detached contact.'
      ],
      [objects]:[
        'Inspect loaded meshes and shared materials before refining geometry, texture sampling and surface response.',
        'Check UV scale and normal orientation. Keep color textures and data maps in their appropriate color spaces and isolate edits to shared materials.',
        'Where repeated props dominate draw calls, evaluate InstancedMesh for compatible variants. Preserve picking identifiers and keep collision data separate.',
        'Inspect close and distant surfaces, shared copies and picking. Compare renderer draw calls and texture counts in the same camera view.'
      ],
      [lighting]:[
        'Trace renderer color management, exposure and tone mapping through the final output pass.',
        'Balance the key light and environment intensity on a neutral material before adjusting contrast. Check for duplicate output transforms in any postprocessing chain.',
        'Compare the direct renderer and composed output with matched exposure to isolate clipping or gamma shifts before changing light intensities.',
        'Inspect the final canvas for clipped highlights and crushed darks. Check that switching postprocessing preserves neutral colors.'
      ],
      [speed]:[
        'Profile the frame loop and renderer counters on a repeatable browser camera path.',
        'Compare CPU work with draw calls, visible triangles and texture counts. Temporarily vary render scale to test whether pixel cost dominates.',
        'Track resource counts across scene changes. Reuse allocations only where the trace shows pressure and verify disposal on teardown.',
        'Replay the path with identical viewport and pixel ratio. Compare frame times and confirm render resources stabilize after reloads.'
      ]
    },
    Godot:{
      [sky]:[
        'Find the active Godot Environment on the camera or WorldEnvironment and tune its Sky material.',
        'Check which resource the scene actually displays. For a procedural sky, align its sun with the directional light and soften the transition into fog.',
        'Check whether the resource is shared across scenes. For an animated sky, choose a radiance update strategy supported by the active renderer and profile its cost.',
        'Switch between scene and gameplay cameras in the target export. Check horizon continuity, color banding and unintended changes to other scenes.'
      ],
      [reflections]:[
        'Inspect Environment lighting and place or retune ReflectionProbe volumes around the relevant geometry.',
        'Match probe bounds to the space and check material roughness. Keep sky or probe coverage for off-screen surfaces when screen-space effects are unavailable.',
        'Compare fixed and refreshed probes where objects move. Reserve frequent updates for visible changes and verify the target rendering method supports the chosen path.',
        'Cross a probe boundary and pan a landmark off-screen in the exported scene. Look for abrupt brightness jumps and stale captures.'
      ],
      [shadows]:[
        'Check the active directional light’s shadow distance and split distribution for the target Godot renderer.',
        'Concentrate detail in the playable range. Balance bias and contact detail before adjusting the directional shadow atlas or filtering quality.',
        'Evaluate the cost of additional splits on the export device. Limit distant casters only where their disappearance is invisible from playable views.',
        'Move through split transitions in the target export. Verify grounded feet and stable fine edges with no abrupt far-shadow cutoff.'
      ],
      [objects]:[
        'Inspect imported mesh LODs and material overrides on the visible scene instances.',
        'Adjust import settings or reusable material resources so reimporting the model preserves the intended normals, texture scale and silhouette.',
        'For repeated props, compare grouped MultiMesh rendering with independent visibility culling. Retain original collision shapes and interaction nodes.',
        'Reimport a representative asset and compare near and far views. Confirm material overrides, interaction points and collision alignment survive.'
      ],
      [lighting]:[
        'Resolve the active Environment and camera exposure settings before tuning direct and ambient light.',
        'Match ambient contribution and tonemapping to the scene’s brightness range. Check renderer support for each effect on the intended export.',
        'Where baked light is present, isolate its contribution before increasing live lights. Avoid applying the same compensation through both environment and camera settings.',
        'Check dark interiors and bright exteriors with the gameplay camera. Compare readability in the editor and exported build.'
      ],
      [speed]:[
        'Profile Godot script, physics and rendering costs during the same scene traversal.',
        'Compare frame spikes with active nodes, draw calls and resource loads. Isolate one expensive path before changing scene structure.',
        'Separate first-use shader or resource work from recurring frame cost. Reprofile repeated scene entry to catch retained nodes or redundant processing.',
        'Repeat the traversal in the target export and check steady frame times, transition spikes and node counts after returning.'
      ],
      'Tune player movement':[
        'Trace input actions into the character’s physics update and collision response.',
        'Use the project’s physics timestep for acceleration and braking. Check how the existing motion API consumes velocity to avoid applying the timestep twice.',
        'Inspect floor detection, slope handling and moving-platform velocity before adjusting control values. Preserve the current coordinate convention.',
        'Repeat short taps and turns at different render rates with fixed physics timing. Compare travel distance and slope contacts.'
      ],
      'Make jumps forgiving':[
        'Buffer jump actions and track time since floor contact in the character’s physics update.',
        'Consume each press once. Clear the grace window on a successful jump and reset grounded state using the existing movement API.',
        'Handle transitions onto moving platforms and one-way floors. Keep buffered inputs separate from deliberate extra-jump allowances.',
        'Test presses immediately before landing and just after leaving an edge. Holding jump must not produce unintended extra launches.'
      ]
    },
    Unity:{
      [sky]:[
        'Identify the active Unity render pipeline and trace the scene’s skybox or sky volume overrides.',
        'Align the sun source and sky tint with the key light. Check which camera and quality settings select the override before editing shared assets.',
        'If the sky changes over time, separate visual animation from expensive environment lighting refreshes and verify smooth transitions between volumes.',
        'Inspect the sky in a player build at the target quality tier. Check the horizon, sun alignment and continuity when crossing volumes.'
      ],
      [reflections]:[
        'Tune Unity Reflection Probe bounds and material smoothness for the surfaces in view.',
        'Check renderer support for probe blending and box projection where room boundaries distort the result. Retain a sky fallback outside probe coverage.',
        'Use baked captures for static surroundings when supported. For moving subjects, compare targeted refreshes with the cost of additional renders using the Profiler.',
        'Walk between probe volumes in a player build and rotate a landmark off-screen. Check blend seams, missing reflections and capture spikes.'
      ],
      [shadows]:[
        'Inspect the active quality tier and render pipeline asset for directional shadow distance and cascade settings.',
        'Fit the useful range to gameplay views. Adjust split placement, bias and filtering on the main caster before allocating a larger map.',
        'Use the Frame Debugger to identify redundant caster passes. Compare shadow quality across supported tiers without silently changing other scenes.',
        'Traverse cascade boundaries in a player build. Verify contact detail, stability on thin shapes and shadow draw cost at the intended tier.'
      ],
      [objects]:[
        'Inspect model import settings, renderer material assignments and any LODGroup thresholds.',
        'Fix normal and tangent issues at import. Tune normal-map strength, smoothness and texture compression for the target build platform.',
        'Check which material changes break batching. Preserve prefab overrides and collider references when replacing a render mesh.',
        'Compare near and far prefab instances in the player build. Check LOD transitions, material consistency and collider alignment.'
      ],
      [lighting]:[
        'Trace the active camera, pipeline and volume overrides for exposure and color grading.',
        'Balance direct, ambient and baked contributions before grading. Use the pipeline’s supported exposure controls to protect highlights and dark silhouettes.',
        'Check volume boundaries and priority conflicts. Where lighting is baked, verify a representative rebake before committing project-wide changes.',
        'Walk from shade into bright light in a player build. Check adaptation, highlight clipping and unintended changes outside the edited volume.'
      ],
      [speed]:[
        'Capture a Unity Profiler trace of the affected sequence in a representative player build.',
        'Separate main thread, render thread, GPU and allocation costs. Link expensive markers to scene objects or render passes before optimizing.',
        'Check spikes on first entry separately from sustained cost. Repeat with instrumentation reduced to estimate profiling overhead.',
        'Repeat the same input sequence at the same quality tier. Compare frame times, allocation spikes and rendered batches.'
      ]
    },
    'Unreal Engine':{
      [sky]:[
        'Trace the active Unreal sky setup and align the directional sun with the atmosphere or sky material.',
        'Where Sky Atmosphere is in use, balance scattering and height fog against the existing exposure. Keep cloud edges readable near the horizon.',
        'If a Sky Light captures the environment, choose a refresh cadence that follows visible changes. Compare cloud and atmosphere pass costs at the target scalability level.',
        'Check low-angle sun, horizon haze and cloud contrast in the packaged scene. Confirm the sky remains coherent at the target scalability level.'
      ],
      [reflections]:[
        'Identify the reflection method selected by the Unreal renderer, post-process settings and target scalability tier.',
        'Tune material roughness and examine off-screen coverage. For capture-based rendering, fit sphere or box captures to local geometry and recapture changed surroundings.',
        'If Lumen is already active, examine its scene representation for missing geometry. For screen-space paths, verify the fallback when a reflected subject leaves view.',
        'Pan past a reflective edge and compare the reflection visualization with the packaged view. Check off-screen coverage and changes between quality tiers.'
      ],
      [shadows]:[
        'Identify whether Unreal uses virtual, cascaded or baked shadows for the affected light.',
        'For virtual shadows inspect cache invalidation from moving geometry. For cascades fit the dynamic range and splits. For baked artifacts inspect lightmap UVs and density.',
        'Profile the dominant caster group before increasing resolution. Check how animated foliage or displaced materials affect stability on the selected path.',
        'Move the camera through near and distant casters. Check contact detail and compare shadow pass cost or baked artifacts in the target build.'
      ],
      [objects]:[
        'Inspect the affected Static Mesh assets, material instances and active geometry detail path.',
        'Refine normals, roughness and texture streaming before adding geometry. Check conventional LODs or Nanite visualization according to the existing asset setup.',
        'Keep collision hulls and sockets intact. Inspect the fallback mesh on platforms using it and localize material changes to avoid altering unrelated instances.',
        'Approach the asset at gameplay speed. Check silhouette transitions, texture residency and collision alignment in the packaged scene.'
      ],
      [lighting]:[
        'Check Unreal camera exposure and Post Process Volume priority before changing light intensity.',
        'Compare direct lighting and indirect contribution at fixed exposure to identify the source of washed-out highlights or blocked shadows.',
        'Restore intended adaptation after isolating the cause. Inspect overlapping volume blends and camera overrides along the gameplay route.',
        'Compare indoor and outdoor views at the target scalability level. Verify exposure transitions preserve playable detail and avoid abrupt brightness jumps.'
      ],
      [speed]:[
        'Use Unreal’s frame timing tools to isolate game thread, render thread and GPU costs.',
        'Capture the affected route and inspect the dominant passes or CPU events. Compare equivalent scalability and resolution settings.',
        'Separate asset streaming and shader warmup spikes from persistent work. Confirm the optimization in a packaged build with the target device profile.',
        'Replay the same route and compare frame-time distribution, expensive passes and visible quality at the same scalability tier.'
      ]
    },
    React:{
      [metrics]:[
        'Trace dashboard filters and source data into the React components that render totals and charts.',
        'Derive related measures from one filtered dataset during rendering. Reuse unit and date formatters and distinguish zero, absent and loading values.',
        'Check component keys and asynchronous updates so a previous range cannot flash under a new label. Provide an accessible text equivalent for chart values.',
        'Render zero, missing and extreme values. Change the range twice quickly and confirm totals, axes and accessible labels agree.'
      ],
      [layout]:[
        'Find the shared React components that control heading, action and panel hierarchy.',
        'Use the existing component variants and spacing tokens to emphasize the primary action. Preserve component identity and reading order across layout changes.',
        'Exercise loading and error branches with long copy. Keep local input state and keyboard focus stable when panels change position.',
        'Tab through the affected view, change its data and resize it. Verify focus, entered values and the primary action remain visible.'
      ],
      [responsive]:[
        'Reflow the existing React component tree using the project’s responsive styles.',
        'Keep forms and controls mounted where possible. Resize charts from their available container width and allow labels to wrap without obscuring actions.',
        'If components observe container size, release listeners on unmount and prevent resize callbacks from causing repeated layout updates.',
        'Resize from narrow to wide while editing. Check retained values, focus, chart bounds and absence of horizontal overflow.'
      ],
      [search]:[
        'Trace the React query, filters and paging state to their owner and the resulting request key.',
        'Update dependent paging with filter changes and ignore outdated responses using the existing request lifecycle. Avoid a second copy of derived results.',
        'Check whether query state must survive URL navigation. Keep cached data scoped to the complete query and distinguish loading from an empty result.',
        'Resolve two searches in reverse order. Verify only the latest rows, counts, filter labels and page state remain visible.'
      ],
      [speed]:[
        'Record the slow interaction in React Profiler and locate the expensive commits.',
        'Trace changing props, context or duplicated state into the affected subtree. Narrow subscriptions or move expensive derivation only where the recording supports it.',
        'Compare browser layout and paint costs with render time before introducing memoization. Check dependency stability and memory use after repeated interactions.',
        'Replay the same interaction in a representative build. Check response timing, commit count and correctness after data changes.'
      ]
    },
    'Next.js':{
      [metrics]:[
        'Trace the Next.js route’s data loading and cache policy through to the displayed charts and totals.',
        'Apply one date range and filter definition to the summary and detail data. Keep interactive chart behavior within the existing client boundary.',
        'Check initial HTML and hydrated labels for timezone or locale drift. Ensure navigating between filters cannot reuse another query’s summary.',
        'Load a filtered URL directly, then navigate to it in-app. Compare totals, units, timestamps and hydrated chart labels.'
      ],
      [layout]:[
        'Locate the Next.js route, shared layout and interactive components responsible for the view.',
        'Reuse the existing layout and type system to prioritize the primary action. Keep initial rendering stable while data or images load.',
        'Check which route states share the layout. Keep loading placeholders aligned with final content and avoid moving static sections into client code for styling.',
        'Compare direct loads and client navigation. Check layout shift, keyboard order and primary action visibility in each state.'
      ],
      [responsive]:[
        'Use the existing Next.js layout and responsive CSS to fit content to narrow viewports.',
        'Avoid deriving the initial markup from browser width. Reserve stable image dimensions and check responsive image sizes against rendered widths.',
        'Inspect loading and error layouts as well as the completed page. Keep navigation targets available before client code finishes loading.',
        'Refresh at narrow and wide sizes, then resize after hydration. Check overflow, unexpected layout shifts and hydration warnings.'
      ],
      [search]:[
        'Identify the active Next.js router and trace URL search parameters into the data query.',
        'Use consistent parsing for direct loads and client navigation. Reset dependent paging and scope cache entries to the effective filters.',
        'Check the boundary between server data and client interactions. Handle an invalid parameter or an old pending navigation without showing the wrong results.',
        'Open a filtered URL directly. Change filters and use Back and Forward. Confirm URL, result order, counts and selected controls agree.'
      ],
      [speed]:[
        'Measure the Next.js route’s server response, request waterfall and client hydration separately.',
        'Identify serial independent fetches or expensive interactive bundles. Keep private data scoped correctly when evaluating caching.',
        'Compare production cold and warm navigation. Defer noncritical work only when the critical path trace supports it and loading states remain usable.',
        'Compare initial load and subsequent navigation on the same route. Check timing, transferred script size and freshness after changes.'
      ]
    },
    'Node.js':{
      [search]:[
        'Trace the Node.js handler’s query parsing through the data adapter to result serialization.',
        'Normalize filter values once, validate pagination bounds and use a stable tie-breaker. Apply the same predicates to the result and count paths.',
        'Inspect the data access plan for broad and selective filters before introducing indexes or caches. Avoid loading full datasets into the event loop for pagination.',
        'Request adjacent pages containing tied values and mixed filters. Check for missing or repeated records and verify the total.'
      ],
      [contract]:[
        'Map the Node.js request handler, middleware and async error boundary to the current response contract.',
        'Validate inputs before expensive work and route rejected operations through the existing error handler. Preserve expected response fields, headers and status codes.',
        'Check the client disconnect and timeout paths. Release acquired resources and prevent late completions from writing a second response.',
        'Exercise valid input, invalid parameters and a rejected operation. Confirm a single response, expected status and no unhandled rejection.'
      ],
      [speed]:[
        'Measure Node.js request latency alongside event-loop delay and downstream timings.',
        'Separate synchronous CPU or serialization work from I/O waits. Bound concurrent downstream calls and avoid blocking unrelated requests.',
        'Distinguish pool queueing, repeated queries and slow individual operations. Check memory growth and tail latency under overlapping requests before adding a cache.',
        'Replay the same request mix at matched concurrency. Compare latency distribution, event-loop delay and response equivalence.'
      ]
    },
    FastAPI:{
      [search]:[
        'Trace FastAPI query parameters and dependencies into the filtered data query.',
        'Validate sort and page inputs at the boundary. Use one filter definition for result rows and counts, with stable ordering for tied values.',
        'Check the generated query for selective and broad filters. Avoid triggering repeated relationship loads when serializing each row.',
        'Exercise omitted, repeated and invalid query parameters through the route. Verify page boundaries, counts and the existing validation contract.'
      ],
      [contract]:[
        'Check the FastAPI route signature, dependency chain and response model against existing clients.',
        'Keep request validation, response filtering and exception handling consistent with the existing API. Preserve field aliases, optional values and status codes.',
        'Check how request-scoped resources are closed on exceptions. Compare the affected OpenAPI schema before and after any model changes.',
        'Run the route tests for valid, malformed and failing requests. Compare response fields and documented error shapes with the baseline.'
      ],
      [speed]:[
        'Profile FastAPI dependency resolution, data access and response serialization separately.',
        'Check async handlers for blocking calls and inspect query counts before optimizing. Use a concurrency model compatible with the installed driver.',
        'Differentiate connection-pool waits from handler work. Verify request-scoped sessions close on timeout and changes do not bypass response validation.',
        'Run equivalent concurrent requests and compare latency, query count and response bodies. Check a slow request does not stall independent calls.'
      ]
    },
    Python:{
      'Validate and normalize rows':[
        'Use the project’s Python CSV reader to validate headers, encoding and typed fields before combining rows.',
        'With the standard csv module, open files with newline handling delegated to the reader. Keep identifier strings intact and report the source and record position for rejected rows.',
        'Handle quoted multiline fields, empty cells and inconsistent header order explicitly. Stream records when inputs are large and keep original files untouched.',
        'Use small fixtures with embedded commas, quoted newlines, leading zeros and malformed fields. Reconcile accepted and rejected record counts.'
      ],
      'Handle duplicates explicitly':[
        'Establish the record key and canonical Python representation before comparing records across input files.',
        'Track the key alongside source positions. Flag exact repeats separately from conflicting values and preserve ambiguous rows for review.',
        'For data too large for an in-memory mapping, use the project’s existing disk-backed approach. Keep results deterministic across file ordering.',
        'Reverse the input order and compare flagged keys. Verify identical, conflicting and distinct records keep their source references.'
      ],
      'Reconcile the summary':[
        'Group validated Python records by the requested keys and reconcile each measure with its source rows.',
        'For monetary values, use the project’s exact numeric representation or Decimal from source strings. Apply the agreed rounding rule at the appropriate aggregation stage.',
        'Keep skipped or conflicting rows traceable and sort exported groups consistently. Verify a failed write cannot replace a complete prior report with partial output.',
        'Compare grouped totals with a hand-checked fixture including missing groups, fractional amounts and a repeated record. Re-read the exported result.'
      ]
    },
    Flutter:{
      'Reproduce and isolate the failure':[
        'Reproduce the failing navigation or lifecycle sequence and capture the first relevant Flutter stack frame.',
        'Trace the affected widget state, controller ownership and awaited callbacks. Fix the first invalid transition and keep failures visible.',
        'Exercise delayed completions after disposal and distinguish widget lifetime from durable application state. Keep subscriptions and controller cleanup paired with their owners.',
        'Replay the failure in a Flutter test with controlled async completion, then repeat the normal route. Verify no framework exceptions or lost state.'
      ],
      'Protect pending changes':[
        'Trace edits from the Flutter controller through the state owner to durable local storage.',
        'Keep unsynced revisions outside transient widget state. Restore pending changes on reopen and use the existing repository to retry a write without duplicating it.',
        'Handle delayed acknowledgements by matching the submitted revision before clearing pending state. Preserve newer local edits if the original request completes after navigation.',
        'Edit offline, leave the screen, restart and reconnect. Complete an older write after a newer edit and confirm the latest text remains intact.'
      ],
      [responsive]:[
        'Inspect Flutter layout constraints where content overflows or input controls become inaccessible.',
        'Use available space and safe insets to adapt the widget tree. Keep focused fields reachable as the keyboard opens and preserve controller state across rotation.',
        'Exercise large text and long localized labels. Use scrolling or flexible sizing where content cannot fit, preserving the semantic reading order.',
        'Run widget tests at narrow widths and enlarged text scales. Verify no overflow exceptions, hidden actions or lost text after resizing.'
      ],
      [speed]:[
        'Profile Flutter frame timing in profile mode on a representative device.',
        'Distinguish UI-thread rebuild and layout cost from raster work before changing the widget tree. Narrow rebuilds or simplify expensive paint operations where measured.',
        'Compare first-use jank with sustained scrolling. Verify image decode sizes and cache pressure before increasing memory use.',
        'Replay the same gesture and compare slow UI and raster frames, memory use and visual behavior.'
      ]
    }
  };
  const aliases=[
    [/^three[. ]?js\b/i,'Three.js'],[/^godot\b/i,'Godot'],[/^unity\b/i,'Unity'],
    [/^(?:unreal(?: engine)?|ue[45])\b/i,'Unreal Engine'],[/^next[. ]?js\b/i,'Next.js'],
    [/^react(?:\.js)?(?![ -]native)\b/i,'React'],[/^node[. ]?js\b/i,'Node.js'],
    [/^fastapi\b/i,'FastAPI'],[/^python\b/i,'Python'],[/^flutter\b/i,'Flutter']
  ];
  function adapt({stack,project,title,body,check,short=false,deep=false}){
    const key=aliases.find(([pattern])=>pattern.test(String(stack||'').trim()))?.[1];
    if(!key || !Object.hasOwn(recipes[key],title)) return {body,check};
    if(key==='Python' && project && !['Auto-detect','Data / scripts'].includes(project)) return {body,check};
    const entry=recipes[key][title];
    return {body:entry.slice(0,short?1:deep?3:2).join(' '),check:entry[3]};
  }
  return {adapt};
})();
if(typeof module!=='undefined') module.exports=Techniques;
