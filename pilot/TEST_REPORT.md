# Visualization pilot — test report

- JavaScript ES module syntax check passed.
- Chromium/Playwright executed embedded standalone HTML successfully (Canvas3D fallback; WebGL2 unavailable in this test environment). Direct file:// navigation was blocked by the test browser's administrator policy, so local-file launching was not independently verified. HTML contains all required data and code.
- Verified four Visualization controls appear; first slider opens; render/day/light/camera controls can be selected and values changed; light state output changes; switch to Software restores five tools; roof explosion translates correctly; switch back to Visualization works; custom route event contains visualization service and local demo href; no uncaught JS errors in tested interaction sequence.
- Non-reduced-motion hover test verified controls hidden early, visible after intro. Reduced-motion mode and mobile viewport smoke test passed.
- Screenshots are actual Canvas fallback results, not Blender renders. Day/night and window illumination are approximate color treatments; no ray tracing, texture reconstruction, evaluated modifiers, full environment, realistic light propagation, interior route validation or WebGL2 verification. No site repository changes or deployment. Source Blender file is unchanged.
