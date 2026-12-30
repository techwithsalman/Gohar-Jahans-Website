# Gohar Jahan's Event Management

This static site has 18 HTML pages. Publish the homepage, pages, css, js and assets directories together over HTTPS. Keep HTTP byte ranges enabled for both MP4s. The inquiry form is a front-end simulation and does not send messages.

## Scrolling and media

The hero uses all 774 video timestamps at 30 fps. Wide layouts use the original assets/202612290217.mp4. If the hero's visible center crop fits within 576 × 1080, it uses assets/hero-portrait.mp4 at the same pixel density. Rotation and resizing re-evaluate that choice. The source and 774 lossless WebP files are retained. Only the opening and closing WebPs serve as posters.

The packet index in js/hero-index.js must match both videos. The browser reads ranges around the current position and decodes a bounded window with WebCodecs. Native video seeking handles unsupported decoders and missing range support. Reduced motion skips the pinned animation and wheel inertia. Touch, keyboard and anchor navigation stay native.

## Rebuild and verify

Run these commands in the project root if replacing the source with a video of the same dimensions and timing. Regenerate the lossless posters from that source too.

```sh
ffmpeg -i assets/202612290217.mp4 -an -vf crop=576:1080 -c:v libx264 -threads 3 -preset medium -crf 22 -g 24 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart assets/hero-portrait.mp4
node tools/build-hero-index.js
node verify_links.js
```

Serve through localhost or HTTPS. Confirm the browser receives 206 responses with Content-Range, test both scroll directions and verify the CTA appears only on the finished hall. When changing scripts, update their version strings in the affected HTML pages to invalidate cached copies.
