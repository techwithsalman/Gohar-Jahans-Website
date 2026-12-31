// Sample the actual document position for every input, including wheel inertia.
(() => {
  const track = document.getElementById('hero-scroll-track');
  const canvas = document.getElementById('hero-scroll-canvas');
  const poster = document.getElementById('hero-scroll-fallback');
  const copy = document.getElementById('hero-copy');
  if (!track || !canvas || !poster || !copy || typeof HERO_INDEX === 'undefined') {
    track?.classList.remove('is-scrubbing');
    return;
  }

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d', { alpha: false });
  const last = HERO_INDEX.count - 1;
  const opening = poster.src;
  const ending = new Image();
  ending.decoding = 'async';
  ending.fetchPriority = 'low';
  const stillURL = index => 'assets/scroll-frames/frame_' + String(index).padStart(4, '0') + '.webp';
  const finalURL = stillURL(last);
  let media = HERO_INDEX;

  let top, distance, bottom;
  let raf = 0;
  let previousIndex = 0;
  let lastPaint = 0;
  let seekTo = -1;
  let exitAnimation = null;
  let requested = -1;
  let drawn = 0;
  let direction = 1;
  let frames;
  let video;
  let seeking = -1;
  let available = -1;
  let nativeClips = !('VideoDecoder' in window) || !('EncodedVideoChunk' in window);
  let useVideo = false;
  let finalReady = false;
  let finalFailed = false;
  let active = false;
  let waitingFor = -1;
  let waitTimer;
  let rescue = null;
  let rescueReady = false;

  // A stalled clip must not strand a stationary visitor. Keep the MP4
  // stream intact and request at most one exact still after a settled seek.
  function watchSeek(index = -1) {
    if (index === waitingFor) return;
    waitingFor = index;
    clearTimeout(waitTimer);
    rescue?.removeAttribute('src');
    rescue = null;
    rescueReady = false;
    if (index < 0) return;
    if (index === last) {
      waitTimer = setTimeout(prepareEnding, 280);
      return;
    }
    waitTimer = setTimeout(() => {
      const image = rescue = new Image();
      image.decoding = 'async';
      image.src = stillURL(index);
      image.decode().then(() => {
        if (rescue !== image) return;
        rescueReady = true;
        schedule();
      }).catch(() => {
        // A cancelled or unavailable still leaves the decoder in control.
      });
    }, 1700);
  }

  function prepareEnding() {
    if (ending.src) return;
    ending.src = finalURL;
    ending.decode().then(() => {
      finalReady = true;
      schedule();
    }).catch(() => {
      finalFailed = true;
      schedule();
    });
  }

  function schedule() {
    if (!raf && active && !document.hidden) raf = requestAnimationFrame(render);
  }

  function release() {
    watchSeek();
    frames?.dispose();
    frames = null;
    if (video) {
      video.onloadedmetadata = video.onseeked = video.onerror = null;
      video.removeAttribute('src');
      video.load();
      video = null;
    }
    requested = seeking = available = -1;
  }

  // Ordinary video seeks also work on hosts without byte ranges, and in
  // browsers that can't expose an H.264 decoder to JavaScript.
  function fallback() {
    release();
    if (nativeClips) useVideo = true;
    nativeClips = true;
    schedule();
  }

  function seek(index) {
    if (!video) {
      video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.onloadedmetadata = schedule;
      video.onseeked = () => {
        available = seeking;
        seeking = -1;
        schedule();
      };
      video.onerror = () => {
        release();
        active = false;
        track.classList.remove('is-scrubbing');
        copy.classList.remove('is-opening');
        copy.classList.add('is-visible');
        copy.inert = false;
        poster.src = finalURL;
        canvas.hidden = true;
      };
      video.src = media.source;
    }
    if (video.readyState < 1 || seeking !== -1 || index === available) return;
    seeking = index;
    // The video track starts after the audio track in this MP4.
    video.currentTime = media.start + (index + 0.5) / media.fps;
  }

  function draw(index, image) {
    if (index === drawn || exitAnimation) return;
    // The original posters are wider than the portrait video. Apply the
    // identical center crop so switching to the final still never changes scale.
    const width = image.displayWidth || image.videoWidth || image.naturalWidth || image.width;
    if (canvas.width !== media.width) canvas.width = media.width;
    ctx.drawImage(image, (width - canvas.width) / 2, 0, canvas.width, canvas.height,
      0, 0, canvas.width, canvas.height);
    canvas.hidden = false;
    drawn = index;
    lastPaint = performance.now();
  }

  function frameReady(index) {
    // A prefetched frame beyond the visible target doesn't need a paint.
    if (index > drawn ? index <= requested : index < drawn && index >= requested) schedule();
  }

  function show(index) {
    if (index === waitingFor && rescueReady) return draw(index, rescue);
    if (index === last && finalReady) return draw(last, ending);
    if (index === last && !frames && !video && !finalFailed) return;
    if (index === 0 && poster.complete && poster.naturalWidth) {
      draw(0, poster);
    }
    if (!useVideo) {
      try {
        if (!frames) frames = nativeClips
          ? new HeroNativeFrames(media, schedule, fallback)
          : new HeroFrames(media, frameReady, fallback);
        if (requested !== index) frames.request(index, direction);
        requested = index;
        if (exitAnimation) return;
        const match = frames.closest(drawn, index);
        if (match) draw(match.index, match.image);
        return;
      } catch {
        fallback();
        return;
      }
    }
    if (available !== -1 && (index > drawn
      ? available > drawn && available <= index
      : available < drawn && available >= index)) {
      draw(available, video);
    }
    if (drawn !== index) seek(index);
  }

  function reveal(visible) {
    if (visible) copy.classList.toggle('is-opening', drawn === 0);
    if (copy.classList.contains('is-visible') === visible) return;
    copy.inert = !visible;
    copy.classList.toggle('is-visible', visible);
    exitAnimation = null;
    if (visible) return;

    // Keep decoding during the short exit, keeping the current endpoint painted.
    // Re-entering the hold cancels this wait without replaying old positions.
    // A partially completed entrance can shorten the opacity transition.
    // Visibility changes at the very end, even after a rapid reversal.
    const fade = copy.getAnimations?.().find(a => a.transitionProperty === 'visibility');
    if (!fade) return;
    exitAnimation = fade;
    const resume = () => {
      if (exitAnimation !== fade) return;
      exitAnimation = null;
      schedule();
    };
    fade.finished.then(resume, resume);
  }

  function render() {
    raf = 0;
    const y = window.scrollY;
    const index = Math.round(last * Math.max(0, Math.min(1, (y - top) / distance)));
    if (y >= bottom) {
      if (frames || video) release();
      // A hash link or scrollbar jump can bypass the timeline entirely.
      // Prepare just the closing still for a return from below the hero.
      if (drawn !== last) {
        reveal(false);
        if (finalReady) draw(last, ending);
        else if (!navigator.connection?.saveData) prepareEnding();
      }
      if (drawn === last) reveal(true);
      return;
    }
    // A scrollbar or anchor seek has a specific destination. A backlog
    // during continuous input should instead resume from the painted frame.
    const change = index - previousIndex;
    if (Math.abs(change) > 70 || drawn < 0) seekTo = index;
    if (change) direction = Math.sign(change);
    previousIndex = index;
    if (index === last && drawn !== last &&
        (last - drawn > 24 || !frames || performance.now() - lastPaint > 250)) prepareEnding();
    // Keep the still in place until the entire invitation has faded.
    if (index !== drawn || (index > 0 && index < last)) reveal(false);
    let next = index;
    if (seekTo !== -1 && (Math.abs(drawn - index) < 10 || Math.abs(index - seekTo) > 40)) seekTo = -1;
    if (seekTo === -1 && drawn >= 0 && !(index === waitingFor && rescueReady) &&
        !(index === last && finalReady) && index !== 0) {
      // The scroll position is never clamped. Only pace catch-up paints,
      // including the few frames buffered while the invitation exits.
      const gap = index - drawn;
      const elapsed = Math.min(33, Math.max(12, performance.now() - lastPaint));
      const step = Math.ceil(Math.min(230, 68 + Math.abs(gap) * 2) * elapsed / 1000);
      next = drawn + Math.sign(gap) * Math.min(step, Math.abs(gap));
    }
    if (next !== drawn || (next !== last && next !== requested &&
        (next !== 0 || !navigator.connection?.saveData))) show(next);
    if (drawn === next && next !== index) schedule();
    watchSeek(index !== drawn && index > 0 ? index : -1);
    if (index === drawn && (index === 0 || index === last)) reveal(true);
  }

  function measure() {
    if (!active) return;
    top = track.getBoundingClientRect().top + window.scrollY;
    const height = track.offsetHeight;
    bottom = top + height;
    const hold = Number(getComputedStyle(track).getPropertyValue('--hold'));
    distance = Math.max(1, height - track.firstElementChild.offsetHeight * (1 + hold));
    const box = canvas.parentElement;
    const next = box.clientWidth * HERO_PORTRAIT.height <= box.clientHeight * HERO_PORTRAIT.width
      ? HERO_PORTRAIT : HERO_INDEX;
    if (next !== media) {
      release();
      media = next;
      // Keep the current pixels during orientation changes. Resize only on
      // the next paint, as assigning canvas.width clears the drawing buffer.
      if (!canvas.hidden) drawn = -1;
    }
    schedule();
  }

  function onScroll() {
    if (window.scrollY < bottom || frames || video) schedule();
  }

  function configure() {
    cancelAnimationFrame(raf);
    raf = 0;
    release();
    seekTo = -1;
    previousIndex = 0;
    direction = 1;
    active = !!ctx && !motion.matches;
    exitAnimation = null;
    const openingVisible = active && window.scrollY === 0;
    copy.classList.toggle('is-opening', openingVisible);
    copy.classList.toggle('is-visible', !active || openingVisible);
    copy.inert = active && !openingVisible;
    track.classList.toggle('is-scrubbing', active);
    const src = active ? opening : finalURL;
    if (poster.getAttribute('src') !== src && poster.src !== src) poster.src = src;
    canvas.hidden = true;
    drawn = 0;
    if (active) measure();
  }

  poster.addEventListener('load', schedule);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', measure, { passive: true });
  window.addEventListener('pageshow', measure);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) release();
    else measure();
  });
  motion.addEventListener('change', configure);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      document.body.classList.toggle('hero-playing', entry.isIntersecting);
    }).observe(track);
  }
  configure();
})();
