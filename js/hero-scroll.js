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
  ending.src = 'assets/scroll-frames/frame_' + String(last).padStart(4, '0') + '.webp';

  let top, distance, bottom;
  let raf = 0;
  let previousIndex = 0;
  let exitAnimation = null;
  let requested = -1;
  let drawn = 0;
  let direction = 1;
  let frames;
  let video;
  let seeking = -1;
  let available = -1;
  let useVideo = !('VideoDecoder' in window) || !('EncodedVideoChunk' in window);
  let finalReady = false;
  let active = false;

  function schedule() {
    if (!raf && active && !document.hidden) raf = requestAnimationFrame(render);
  }

  function release() {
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
    useVideo = true;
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
        copy.inert = false;
        poster.src = ending.src;
        canvas.hidden = true;
      };
      video.src = HERO_INDEX.source;
    }
    if (video.readyState < 1 || seeking !== -1 || index === available) return;
    seeking = index;
    // The video track starts after the audio track in this MP4.
    video.currentTime = HERO_INDEX.start + (index + 0.5) / HERO_INDEX.fps;
  }

  function draw(index, image) {
    if (index === drawn || exitAnimation) return;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.hidden = false;
    drawn = index;
  }

  function frameReady(index) {
    // A prefetched frame beyond the visible target doesn't need a paint.
    if (index > drawn ? index <= requested : index < drawn && index >= requested) schedule();
  }

  function show(index) {
    if (index === last && finalReady) {
      draw(last, ending);
      return;
    }
    if (index === 0 && poster.complete && poster.naturalWidth) {
      draw(0, poster);
    }
    if (!useVideo) {
      try {
        if (!frames) frames = new HeroFrames(HERO_INDEX, frameReady, fallback);
        if (requested !== index) frames.request(index, direction);
        const match = frames.closest(drawn, index);
        if (match) draw(match.index, match.image);
        requested = index;
        return;
      } catch {
        fallback();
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
    if (copy.classList.contains('is-visible') === visible) return;
    copy.inert = !visible;
    copy.classList.toggle('is-visible', visible);
    exitAnimation = null;
    if (visible) return;

    // Keep decoding during the short exit, but leave the last frame painted.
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
    if (index !== previousIndex) direction = Math.sign(index - previousIndex);
    previousIndex = index;
    if (index < last) reveal(false);
    show(index);
    if (index === last && drawn === last) {
      reveal(true);
      if (y >= bottom && (frames || video)) release();
    }
  }

  function measure() {
    if (!active) return;
    top = track.getBoundingClientRect().top + window.scrollY;
    const height = track.offsetHeight;
    bottom = top + height;
    const hold = Number(getComputedStyle(track).getPropertyValue('--hold'));
    distance = Math.max(1, height - track.firstElementChild.offsetHeight * (1 + hold));
    schedule();
  }

  function onScroll() {
    if (window.scrollY < bottom || drawn !== last || frames || video) schedule();
  }

  function configure() {
    cancelAnimationFrame(raf);
    raf = 0;
    release();
    active = !!ctx && !motion.matches;
    exitAnimation = null;
    copy.classList.remove('is-visible');
    copy.inert = active;
    track.classList.toggle('is-scrubbing', active);
    poster.src = active ? opening : ending.src;
    canvas.hidden = true;
    drawn = 0;
    if (active) measure();
  }

  ending.decode().then(() => {
    finalReady = true;
    schedule();
  }).catch(schedule);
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
