# EchoAI rendering performance

Measured and improved on December 12, 2026. The main cost was continuously rendering two WebGL effects at the browser's high refresh rate, together with repeatedly recalculating styles throughout card content during pointer movement.

## Changes

- DarkVeil renders at up to 30 fps with a 500,000-pixel drawing-buffer budget. Its CSS dimensions still fill the viewport. Saturation and brightness are applied in the shader instead of an additional CSS filter over the full canvas.
- The crystal ball renders at up to 60 fps with 1,600 particles and capped device resolution. Pointer listeners are attached to the ball rather than the entire window. Rendering pauses when hidden or outside the viewport; changing motion preferences also updates it.
- MagicBento updates at most 60 times per second and stops scheduling frames once its effects settle. It observes visible surfaces, caches geometry until scrolling/resizing or structural changes, and skips distant surfaces. Only decorative overlays receive changing CSS variables, so card text and icons avoid inheriting updates. Existing overlays and state survive text changes and sorting.
- Glass blur is reduced from 20px to 8px on cards and panels. Repeated message bubbles, nested settings boxes and small buttons avoid additional backdrop filters. Transparent welcome cards, white borders and the glass sidebar remain.
- The orb and chat bubbles are memoized to avoid unnecessary work while composing a message.

## Comparison

The same headless Microsoft Edge environment and 1440×960 viewport sampled each scenario for approximately 2.5 seconds. Pointer samples repeatedly moved across the same part of the page. These figures describe this local benchmark, rather than guaranteed frame rates on every PC.

| Scenario | Main-thread work before | After | Reduction |
| --- | ---: | ---: | ---: |
| Chat, idle | 420 ms | 148 ms | 65% |
| Chat, pointer moving | 1,862 ms | 283 ms | 85% |
| Files, idle | 429 ms | 138 ms | 68% |
| Files, pointer moving | 2,114 ms | 344 ms | 84% |

In the file-page pointer sample, style-recalculation time fell from 1,420 ms to 119 ms (92%). The 95th-percentile animation-frame interval fell from 20 ms to 3.4 ms in the test browser. The idle chat sample drew the background 75 times instead of 646 times; its drawing buffer decreased from 777,600 to 418,176 pixels. The ball's draw calls decreased from 1,938 to 450. Both the before and after samples reported zero main-thread tasks over 50 ms.

Run the comparison tool with Vite already running:

```powershell
node scripts/profile-performance.mjs latest
```

Results are written to the ignored `artifacts/performance/` directory. The recorded runs are `baseline.json` and `optimized.json`. The tool counts real WebGL draw calls and decoration style writes and reads Chromium performance counters. Its own instrumentation adds some overhead to both runs.

## Verification

The full 20-test browser suite and production build pass. The new performance regression check covers rendering caps during typing, retained ball canvas, the background pixel budget, and pointer updates confined to decorative layers. Existing checks cover the branched sidebar, all pages, chat, uploads, mobile navigation, keyboard focus and reduced motion. Screenshots of the welcome page and file library were reviewed after the changes.

AI provider response time and the demo assistant's existing short simulated search delay are separate from rendering performance and were not changed.

## File filters

On December 13, 2026, the GooeyNav file filters kept their 28 px desktop height and 36 px touch targets. The selected label now changes immediately. The glass effect uses eight droplets, a 240 ms flight setting, and a shorter spring response. Light labels stay readable across the translucent pill, so the filters skip the duplicate text layer and its per-frame contour calculation. The drawing buffer uses a smaller margin based on droplet travel. A solid white edge on the empty-state folder also reduces the graphics work when a filter first returns no files.

In a local headless Edge run on My Files, the first selection changed from All Files to PDF. Eight more selections followed at 165 ms intervals, including an empty result. Each viewport ran for 3.8 seconds after warm-up. The table shows the time until the first animation stopped and the average JavaScript time in animation callbacks that drew the filter canvas. These measurements depend on the device and browser.

| Viewport | Initial settle time | Updated settle time | Initial callback | Updated callback |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 | 1,128 ms | 422 ms | 2.71 ms | 0.11 ms |
| 390 × 900 | 1,151 ms | 405 ms | 4.42 ms | 0.11 ms |

Run `npm run test:ui -- e2e/gooey-filters.spec.js` with the local app running to check selection, rapid retargeting, idle rendering, reduced motion, layout and touch input.

## Live logo follow-up

This describes the intermediate animated-logo version. The user's subsequent static-only request now uses a small PNG for navigation branding, with no logo renderer or draw calls.

The navigation logo now uses the same live crystal-ball component as the center orb, with a 30fps cap and 200 particles. Only the visible sidebar or mobile-header logo mounts its renderer. It renders into 1,156 pixels at device scale 1. The `live-logo.json` profile recorded 225 logo draw calls over 2.5 seconds (three passes per frame, 30 frames per second). The file-page pointer sample used 490 ms of main-thread work versus 2,114 ms in the original baseline, and retained a 3.4 ms 95th-percentile frame interval in the test browser. Five targeted browser checks and the production build pass, including changing logo pixels, mobile renderer handoff and separate logo/center rendering budgets.
