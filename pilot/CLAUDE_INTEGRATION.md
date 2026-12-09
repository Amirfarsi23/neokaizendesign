# neoKaizen Design — Architecture & Visualization pilot

## Scope and status

Second service preview, extending the approved Software & Tools V3 architecture on the **same shared scene** from `alpine_villa_redesign2.blend`. Both Software and Visualization are interactive in this standalone package; XR is not yet implemented. No additional Next/Weiter button. The original source Blender file and existing website are unchanged. This is a functional interaction prototype, not an approved production render or deployment.

## Mandatory production entry and transitions

- Initial homepage: photoreal architectural experience from the final Blender model, natural materials, landscape, water and subtle atmospheric effects, with a slow continuous camera path. No technical overlays. Existing UI palette: #009688, #17191C, #2E343B, #D5B48A, #F1EFEB; do not tint natural materials to match UI.
- Hover/focus on Visualization, or tap on touch: preserve actual current camera pose and scene, gently retarget to the visualization route. Do not cut, teleport, change houses or replace the scene with another GIF. Progressively transition from the current finished appearance through a brief neutral clay study and back to the refined material/lighting presentation. Prototype sequence lasts approximately 4.2 s, with the clay state near the first third. Production may add a brief elegant wireframe stage, then clay, materials and light. Do not hide normal site navigation behind the animation.
- Camera in production follows an authored, collision-free path around the terrace and into a suitable interior (after validation on evaluated Blender geometry). Continue from the current live pose when interrupted by another service. The prototype only implements exterior camera poses; do not claim interior path validation.
- At the end, reveal discreet spatially anchored glass-like controls, only one slider expanded at a time; the material slider opens by default. Keep the house central. On click/tap the mode persists. Hovering another service can switch modes; Escape/reset restores the initial cinematic hero. Honor reduced motion and focus accessibility.

## Four Visualization interactions

| UI label | Prototype behavior | Required production implementation |
|---|---|---|
| Material & Licht | Reversible 0–100 blend between neutral clay and extracted base colors | Preserve original shader/material identity; blend clay to evaluated PBR material textures, roughness, normal detail and lighting without changing geometry. |
| Tageszeit | Continuous stylized day/night color and background variation | Rotate sun direction and vary environment intensity, exposure, sky, shadows and interior light contribution. |
| Kamera | Reversible exterior path across three authored camera poses | Curated continuous route with collision checks, real perspective, smooth speed and optional interior view at appropriate eye level. |
| Licht | 0/1 toggle of simulated warm window appearance | Anchor a tiny lightbulb to the relevant fixture; hover previews light, click latches it, update actual light and emissive materials, shadows and reflections. No whole-building recolor. |

The prototype light control is a window-associated visual simulation, not physical lighting. No microphone, camera, tracking or collection of personal data. Do not present this as a commercial rendering tool.

## CTA and routing

After the visualization preview, a small `Visualisierung entdecken ↗` link appears. On click it follows the existing V3 gentle approach/fade pattern, then emits `neokaizen:service` with `{service: 'visualization', href}`. `href` must be the actual existing Architecture & Visualization route. Do not assume the preview's local #visualization-details anchor is the live route. Preserve direct service navigation and the consultation CTA. `preventDefault()` on the custom event to let the site router navigate. Reduced motion skips the animated approach. The existing project gallery is not redesigned or modified.

## Files and mounting

- `preview.html`: dependency-free standalone preview with embedded geometry, JS and CSS. Open in a normal desktop browser (not the chat attachment preview). The test environment blocked direct file:// navigation, but the same embedded HTML executed in Chromium's page context. No CDN or network requests required for the embedded preview.
- `src/software-pilot.js` / `src/software-pilot.css`: extended V3 component, maintaining its name for compatibility. Both Software and Visualization use one renderer and one set of meshes. Do not mount two independent instances for the two service modes.
- `public/villa.geometry.json` / `public/villa.preview.glb`: same 85 source mesh objects as V3. GLB is approximate preview geometry, not an evaluated production export. No new alternative villa.
- `tools/build_preview.py`: rebuild HTML from sources. `tools/test_preview.py`: reproducible smoke tests, Python Playwright/Chromium. `tools/export_with_blender.py`: inherited optional studio export, not executed here, excludes environment and lights. For production, create a separately optimized evaluated export with materials, landscape, lights and textures; do not overwrite original Blender file.
- `SOFTWARE_V3_REFERENCE.md`: original Software V3 integration contract, retained for context. This new file supersedes its statements that only Software is enabled. Keep its non-negotiable site boundaries and tool definitions.

Mount for an HTTP development environment after checking actual repository and asset paths:

```html
<script type="module" src="./src/software-pilot.js"></script>
<neokaizen-software-pilot src="./public/villa.geometry.json"
  service-href="ACTUAL_SOFTWARE_ROUTE"
  visualization-href="ACTUAL_VISUALIZATION_ROUTE"
  style="--pilot-height:100vh"></neokaizen-software-pilot>
```

Reuse existing site renderer/framework where appropriate. Preserve names and original object transforms, route all service modes through a common state machine, anchor controls via projected world coordinates. Do not blindly paste the prototype page into production. Use feature branch/private preview, owner approval before deployment. Keep original demos (Eicha Kuchl, Badplaner, Gartenplaner, Kaizen Manager), XR content and architecture gallery unchanged. No fake team, client, performance, savings or verified BIM claims.

## Production acceptance gate

The prototype's base-color rendering is **not acceptable as the final website hero**. Blender evaluated export, PBR textures, correct glass, shadows, HDR environment, optimized forest/mountains, realistic interactive water, real lights, weather and interior camera validation remain mandatory for the visual target. Preserve quality while reducing GPU cost. Validate on real WebGL2 devices, mobile and accessibility. Confirm no camera collision, no overlays in initial hero, interruptible transitions, reversible sliders, physically coherent lighting, stable navigation and no regressions. Do not deploy until the owner approves visual quality.
