# Gohar Jahan's Event Management

The static site contains 18 HTML pages. Serve `index.html`, `favicon.ico`, `pages/`, `css/`, `js/` and `assets/` together over HTTPS. Native MP4 seeking uses HTTP byte ranges. The inquiry form prepares a draft for the visitor to send in their email application.

## Hero playback

The pinned hall follows document scroll position. The original timeline contains 774 pictures over 25.8 seconds at 30 fps. Its endpoints are numbered 0 and 773.

- `js/main.js` owns desktop wheel momentum. Touch, keyboard and anchor navigation use browser scrolling. Reduced motion bypasses the scrub and wheel inertia.
- `js/hero-scroll.js` coalesces scroll and decoder events into a single pending animation frame. The invitation is visible at the start, fades before the first moving picture and returns after the decorated hall is drawn. Catch-up paints are paced independently of document motion. Large intentional seeks target the requested scene directly.
- `js/hero-frames.js` streams versioned, independently playable MP4 clips. The WebCodecs path reads ordinary cacheable responses and decodes indexed packets as they arrive. It estimates lookahead from recent motion, request latency and transfer rate. The next request can start before the previous download finishes. It keeps useful responses through a reversal and allows at most two concurrent clip requests. It releases media buffers outside the hero and when the document is hidden.
- Browsers without a usable WebCodecs decoder seek within native inline video elements. The original continuous MP4s remain a fallback. If a stationary seek remains unresolved, the controller can request the individual WebP for that position. It does not load the 774 WebPs as an animation.
- An interrupted active clip can resume once from the last received byte. The player checks the returned byte range and accepts a full replacement if the server ignores the range. `node tools/verify-hero.js` simulates both responses on both tracks and checks the reconstructed bytes.
- Wide layouts use ten silent 1920 × 1080 H.264 clips, with a keyframe every 12 frames. Narrow layouts use five clips remuxed without re-encoding from the existing 576 × 1080 portrait rendition. Portrait is chosen only where CSS cover already hides the sides. Both sets retain the full sequence and BT.709 colour. The original Full HD file and source WebPs are retained in `assets/`.
- The compressed clip budget is 36 MB on wide screens, 20 MB on devices reporting 4 GB or less and 11 MB for the portrait stream. Decoded-picture limits are 20 wide or 26 portrait, reduced to 15 on constrained devices. WebCodecs playback uses OffscreenCanvas when available to release the decoder's output surfaces immediately. The independent bitmap window can occupy about 166 MB at Full HD or 65 MB in portrait. Devices reporting 2 GB or less and browsers without OffscreenCanvas prefer software decoding with a smaller YUV footprint. These estimates exclude transient output, browser codec references and canvas buffers.

## Rebuild the delivery media

Run from the project root with FFmpeg (libx264), FFprobe and Node. Use a new clip version for changed media and update the two timeline calls in `tools/build-hero-index.js` before reindexing. The following PowerShell commands reproduce the current encodes in a clean output directory. Keep the source masters intact.

```powershell
New-Item -ItemType Directory -Force -Path assets/hero
$wide = Join-Path $env:TEMP 'gohar-wide-v2.mp4'
ffmpeg -n -i assets/202612290217.mp4 -map 0:v:0 -an -c:v libx264 -threads 3 -preset fast -crf 22 -g 12 -keyint_min 12 -sc_threshold 0 -bf 2 -refs 2 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart $wide
ffmpeg -n -i $wide -map 0:v:0 -an -c copy -f segment -segment_times 2,6,10,14,17,19,21,23,24.4 -reset_timestamps 1 -segment_format_options movflags=+faststart assets/hero/hall-v2-%02d.mp4
ffmpeg -n -i assets/hero-portrait.mp4 -map 0:v:0 -an -c copy -f segment -segment_times 5,13,18,22 -reset_timestamps 1 -segment_format_options movflags=+faststart assets/hero/aisle-v1-%02d.mp4
node tools/build-hero-index.js
node tools/verify-hero.js
node verify_links.js
```

The packet offsets depend on the final MP4 bytes. Do not transcode or rewrite those files after indexing. Update the script versions in the homepage together. A change to the source film also requires matching WebP posters and a new portrait rendition.

## Playback checks

Use localhost or HTTPS. Check the opening and closing CTA, reversal during a fade, a rapid scrollbar seek, slow wheel gestures, touch scrolling, rotation, reduced motion and navigation away from the hero. Verify playback with WebCodecs disabled. Use cold and warm browser contexts with network throttling. Compare distinct canvas frame numbers over elapsed time, inter-paint gaps, repeated requests, transferred bytes and peak retained video pictures. The endpoint fade holds the still for roughly 210 ms. Count it separately from interruptions inside the transformation.

A 22-second forward sweep needs roughly 12.7 Mbps for the wide clips or 3.5 Mbps for portrait on a cold cache, before overhead and other assets. A slower connection or a large seek into uncached material can still delay a frame. The page remains scrollable throughout.
