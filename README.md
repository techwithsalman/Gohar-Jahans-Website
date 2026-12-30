# Gohar Jahan's — local redesign preview

This folder is the separate cinematic redesign. The original working website remains in the parent folder. The redesign includes all 14 pages, the original video and all 774 lossless WebP frames. The production hero decodes the original MP4 and uses only the first and last WebP as posters.

The shared visual design is in `css/redesign.css` and the section reveals and image parallax are in `js/redesign.js`. The existing scrolling and hero decoder remain in `js/main.js`, `js/hero-scroll.js` and `js/hero-frames.js`.

Run a local HTTP server from this folder to preview. The running review server is available at http://127.0.0.1:4174/. The previous version is available at http://127.0.0.1:4173/ while its server is running.

The inherited inquiry form is a front-end simulation and does not send inquiries. Connect a real form service before treating submissions as delivered.

---

# Gohar-Jahans-Website

This is a static HTML site. Publish `index.html`, `pages/`, `css/`, `js/`, `assets/images/`, `assets/icons/`, the original `assets/202612290217.mp4` and the two posters in `assets/scroll-frames/` (`frame_0000.webp` and `frame_0773.webp`). Use HTTPS and keep HTTP byte ranges enabled for the MP4. Test through localhost or HTTPS to exercise the indexed decoder.

Desktop wheel input uses a short, damped glide in `js/main.js`. Touch, keyboard, anchors and nested menus use browser scrolling. The homepage canvas follows the document position, using `js/hero-index.js` to read short spans of the original video. The final room stays pinned for the text reveal. Browsers without WebCodecs or servers without byte ranges use native video seeking. Reduced motion shows the completed venue and skips both the pinned timeline and the wheel glide.

The full lossless WebP export is a local master. Only the opening and closing images are needed on the server. If the MP4 changes, regenerate the index with `node tools/build-hero-index.js` from the project root with FFprobe installed. Regenerate and verify the posters, update the final filename in `.gitignore` if the frame count changes, and deploy the index and media together.

Run `node verify_links.js` to check the 14 pages. Check the browser's network panel for HTTP 206 responses to MP4 range requests when previewing the hero.
