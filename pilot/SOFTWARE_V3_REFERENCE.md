# neoKaizen Design — Homepage 3D Software & Tools Pilot

**Status:** working standalone concept pilot; ready for review, not approved for production deployment.

## 1. Objective and scope

Build one shared architectural experience for the homepage, based on the user's `alpine_villa_redesign2.blend`. The three eventual modes are Software & Tools, VR · AR · MR and Architecture & Visualization. This delivery implements **Software & Tools only**. Do not generate alternative villas, substitute stock imagery, or reintroduce three GIF cards. The owner wants an artistic architectural experience, not a dense engineering dashboard.

This package contains actual raw mesh data extracted from the supplied Blender file (85 mesh objects; 4,254 triangles), with object names and original coordinate relationships. The source `.blend` was not modified. The pilot intentionally omits the heavy mountains, terrain, Geometry Nodes forest, tree library meshes and deep plinth. The redesigned model has an independent `Roof_Slab`, a revised entrance, glazing and hot tub. Combined meshes are not subdivided further. IFC classes remain proposed, not verified. The direct extraction does not evaluate Blender modifiers or reproduce the original shader graphs, textures, lighting or render engine. These are studio-preview assets, not final production-quality exports.

## 2. Package contents

| Path | Purpose |
|---|---|
| `preview.html` | Self-contained standalone demo; open in a modern browser. No installation, CDN, backend or external assets required. |
| `src/software-pilot.js` | ES module defining `<neokaizen-software-pilot>`, native WebGL2 renderer with Canvas projection fallback, camera and interactive controls. |
| `src/software-pilot.css` | Scoped Shadow DOM styles, responsive layout, floating transparent micro-controls. |
| `public/villa.geometry.json` | Actual base mesh geometry, object names, group labels, bounds, suggested IFC mapping, source material names and source SHA-256. Geometry is Y-up; the unit interpretation is unverified. |
| `public/villa.preview.glb` | Portable GLB representation of the same base meshes, in glTF Y-up, with approximate preview materials. Useful for future Three.js integration; the current standalone renderer uses JSON instead. |
| `tools/extract_base_mesh.py` | Reproducible, limited read-only extractor for this 64-bit little-endian Blender 4.3 file; Python dependencies numpy, scipy, trimesh. |
| `tools/export_with_blender.py` | Optional export of evaluated studio geometry with installed Blender 4.3+. Not run in the current environment. |
| `tools/build_preview.py` | Rebuild standalone HTML from the source JS, CSS and JSON (Python standard library only). |
| `tools/test_preview.py` | Browser interaction smoke test (Python Playwright + Chromium). |
| `TEST_REPORT.md` | What was verified and what remains untested. |
| `preview-*.png` | Actual screenshots from the test browser, not concept images. |

## 3. Interaction sequence

1. **Architectural hero (default):** start with the fully rendered villa, materials, forest, mountains, pool and natural lighting in production. No engineering labels or tools visible. Slow elevated cinematic camera movement, optional subtle snowfall or rain. The standalone pilot demonstrates camera and approximate base-color materials only; it is not the final rendered hero. Three unobtrusive service labels sit at the bottom. Only Software & Tools is enabled in the pilot.
2. **Software entry:** after a 140 ms pointer dwell (or focus/tap), continuously interpolate camera position and target from the live hero to the engineering view over approximately 2.8 seconds, while blending original materials to a neutral clay/BIM presentation. No cut, teleport, replacement building or sudden panel. Fade weather out. Fade in anchors only after approximately 83% of the transition. Lock on click/tap or slider interaction; if unlocked, leaving the stage returns to hero. Escape/reset reverses the transition. Keep tool controls accessible only once revealed. Keep camera steady when interacting.
3. **Service navigation:** after the mode is visible, show a separate subtle `Software & Tools entdecken ↗` link and reset. Link hover/focus offers visual feedback, click initiates a gentle camera approach toward the actual revised entrance, fades to #17191C and dispatches a cancelable `neokaizen:service` event with `{service: "software", href}` after 1.45 seconds. Reduced motion skips the animated approach. The real route must come from the repository, not a guessed URL. Keep direct access to all service pages through normal site navigation.
4. Hover a hotspot to preview its control (unless another tool has been locked). Click or tap to lock/select the tool; this allows moving the pointer onto the slider. Escape or Zurücksetzen restores the initial state. Clicking another hotspot switches the mode. All sliders are reversible and keyboard-operable. Respect prefers-reduced-motion.
5. Bauteile / Exploded View: slider 0–100; translate facade elements outward, walls away from the core and structure upward. Pair glazing and frames, and keep door parts together. Reassembly restores exact source positions. Show small object-name and proposed IFC labels. The geometry is not changed in storage. Combined structural meshes remain combined.
6. Materialvarianten: three visual finish packages (Basis, Standard, Premium); update facade, frame and flooring colors. This is a material-variant demo, not a priced estimate. Add actual price calculation only with separately validated unit/quantity and cost data and the owner's approval.
7. Bauteilfilter: select all/windows/doors/walls/structure/slabs; isolate chosen category using #009688 and mute all other objects. The shown count refers to mesh objects, not a certified count of physical components.
8. Baustellendokumentation: move camera toward the front glazing; show a window-linked annotation and four example buttons (photo, voice, text, file). These are illustrative only; no microphone, camera, uploads, persistence or personal data handling.
9. Datenausgabe: slider reveals actual orthographic geometry projections and a grouped-object count table; these are not BIM quantities, construction drawings, sections or IFC exports. The front and side views use the extracted model. No fake cost savings or invented model information.

The pilot is a single scene and object state, not independent GIFs or rendered videos. The actual final home page must share the same scene across the three services. The pilot currently uses a dedicated custom element to make the experiment reviewable without changing existing site code.

## 4. Design contract

- Exact brand `neoKaizen Design`, lowercase and visually smaller `neo`, dominant Kaizen, secondary Design.
- Approved Alpine Cinema tokens: `#009688` brand teal, `#17191C` primary charcoal, `#2E343B` slate, `#D5B48A` warm accent, `#F1EFEB` soft white. Do not bring back dark green backgrounds. Keep natural scene material colors distinct from UI colors.
- Architecture first; controls are restrained, floating, transparent with subtle blur, small type and thin lines. Keep hit targets usable for touch, with focus indicators and readable text. Never place a big fixed control sidebar on the homepage.
- German public-facing interface. Technical comments/integration instructions may remain English.
- No required scrolling, no blocking animations, and no autoplay audio. Keep independent accessible service links and consultation CTA on the actual home page.

## 5. Integrate with the existing site (Claude)

**Inspect the actual repository and framework first.** No repository files were inspected or changed for this package. The standalone component is framework-neutral and uses no dependencies, but it does not automatically know the site's routing/build paths. Do not paste the entire preview HTML into the production homepage or replace its navigation. Use a feature branch or a private preview route and obtain owner approval before switching the homepage or deploying.

### Option A — review prototype as-is (recommended first)

Preserve `src/` and `public/` folder relationships, serve via an HTTP development server, and mount:

```html
<script type="module" src="./src/software-pilot.js"></script>
<neokaizen-software-pilot src="./public/villa.geometry.json"
    service-href="REPLACE_WITH_EXISTING_ROUTE" weather="clear"
    style="--pilot-height: 100vh"></neokaizen-software-pilot>
```

The JS loads its CSS relative to the module. For bundlers that transform URLs, resolve/import the CSS and geometry using the existing bundler asset handling. Alternatively, pass the JSON and CSS text as properties before appending the component:

```js
import './src/software-pilot.js';
const el = document.createElement('neokaizen-software-pilot');
el.geometryData = geometry; // parsed object from villa.geometry.json
el.styleText = cssText;      // raw CSS string
mountNode.append(el);
```

`neokaizen:ready` is emitted when loaded. `neokaizen:service` is emitted from the separate Software & Tools entdecken link, with `{ service: 'software', href }`; preventDefault() to let the site router navigate. Without interception the component uses location.assign(href). The preview links to a local demo section. `weather="clear"` (default), `snow`, or `rain` selects an optional illustrative CSS atmospheric layer. Use real semantic links for service-page navigation, distinct from hover/click preview activation. The component includes prototype-only branding and footer text; remove duplicate site chrome when integrating. The custom element isolates CSS and releases its animation frame, observer and GPU buffers on disconnect. Add production lazy loading, context-loss recovery/static fallback, visibility throttling, and cross-browser accessibility checks as part of integration.

### Option B — production scene (after visual approval)

If the existing website already has Three.js, reuse the existing renderer and shared scene rather than maintaining two full renderers. Import `villa.preview.glb` for early development; its named nodes map to the JSON records. Port `groupOffset`, material presets, filtering and metadata logic from the pilot to the shared scene. Keep a canonical base transform for each object. Render floating DOM controls by projecting object/world anchors to screen coordinates, with occlusion and collision handling. Maintain a state machine for the three future modes. Do not simply copy this studio renderer as a promise of photorealism.

For the full Blender-derived scene, run the included optional script on a machine with Blender installed:

```bash
blender -b alpine_villa_redesign2.blend --python tools/export_with_blender.py -- public/villa.evaluated.glb
```

This optional script is **not tested** here. Inspect the evaluated GLB visually, verify exported object transforms/names, material appearance, texture baking, transparent glass, source shader limitations and optimization. It is a studio export, not the full landscape. For the shared homepage, optimize terrain/forest separately, use instancing and LODs, preserve original building detail, and bake or rebuild incompatible material node graphs and lights. Do not overwrite the supplied source `.blend`.

## 6. Non-negotiable site boundaries

- No rebuilding/recoloring the internal Eicha Kuchl, Badplaner, Gartenplaner or Kaizen Manager tools; retain code, assets, behavior and URLs except separately verified fixes.
- Preserve the existing architecture gallery and existing XR service content. No new 360° tour offering.
- Maintain the three service pages and consultation CTA. Do not treat consulting as a fourth portal.
- Do not invent clients, team size, savings metrics, IFC classifications, quantities or pricing as verified data. The pilot's IFC mappings are explicitly suggestions.
- Do not deploy or make irreversible changes without approval. Use an opt-in preview route for testing.

## 7. Acceptance criteria before moving to XR and Visualization

- Owner confirms studio look, unobtrusive floating controls, camera framing and architectural composition.
- Explode and assemble are reversible; door/frame/glass alignment remains intact. No collisions or ugly overlaps in final refined scene.
- Material presets visibly change actual geometry surfaces; filtering highlights the chosen category; documentation and data controls work as described.
- Browser, mobile, touch, keyboard and reduced-motion behavior verified. No console errors, no broken routes or regressions in existing tools.
- Owner agrees on refinements to full Blender material/lighting workflow before building XR/Visualization. The final artistic rendered opening is a mandatory production acceptance gate. The pilot has only color-based shading, approximate camera animation and optional 2D weather overlays; real PBR rendering, lighting, landscape, interactive water and camera collision validation remain deferred. Do not deploy the studio fallback as the intended homepage.

## 8. Production cinematic hero — mandatory, not optional

Use the revised source Blender file exclusively. Build a single continuous scene with original geometry and material identities, not three videos or a crossfade between unrelated compositions. Preserve the actual camera position when interrupted by a new hover; retarget from the current pose, including when returning from another mode. Use evaluated geometry, PBR textures and baked/compatible lighting, HDR environment, correct glass and shadows. For performance, use optimized LOD landscape and tree instances, compressed textures and geometry, adaptive pixel ratio. Use true spatial particles for optional snow/rain and no automatic disruptive weather switching; keep one art-directed weather preset and a clear-weather fallback. The CSS weather in the preview is only a placeholder. Keep the hero above the engineering tool view in visual fidelity. The idle camera may follow a curated collision-free exterior or interior spline, while the tool transition moves to the approved exterior engineering camera. Use a single state machine with interruptible animation, optional camera paths verified against evaluated meshes, and reduced-motion/touch alternatives. Do not make the user wait for any cinematic transition to reach a service page via standard navigation.

The full photoreal hero requires Blender on the owner's machine and subsequent visual approval. No evaluated production render was generated here. The original source file is not included in the ZIP; use the owner's final `alpine_villa_redesign2.blend`.
