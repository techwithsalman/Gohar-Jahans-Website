/**
 * GOHAR JAHAN'S EVENT MANAGEMENT - MAIN APPLICATION ENTRY POINT
 * Initializes site modules, theme persistence, and core features
 */

(() => {
  const STORAGE_KEY = 'gj_theme';

  const getSavedTheme = () => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  };

  const applyTheme = (theme) => {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  };

  const syncToggleButtons = (theme) => {
    const isDark = theme === 'dark';
    document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(isDark));
      btn.setAttribute('aria-label', isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode');
      btn.setAttribute('title', isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode');
    });
    document.querySelectorAll('.mobile-theme-toggle').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(isDark));
      const label = btn.querySelector('.mobile-theme-label');
      if (label) {
        label.textContent = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';
      }
    });
  };

  // Apply saved theme immediately
  applyTheme(getSavedTheme());

  function initPageScroll() {
    const enabled = matchMedia('(any-pointer: fine) and (prefers-reduced-motion: no-preference)');
    const root = document.documentElement;
    const locked = () => root.matches('.drawer-open, .lightbox-open');
    let frame = 0;
    let position = 0;
    let target = 0;
    let velocity = 0;
    let lastTime = 0;
    let lastPaint = 0;

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      velocity = 0;
    }

    function glide(time) {
      // Yield immediately to scrollbars, focus changes, history and overlays.
      if (locked() || Math.abs(window.scrollY - lastPaint) > 1) return stop();
      // Don't turn a delayed paint into one large catch-up step.
      const dt = Math.min(34, Math.max(0, time - lastTime)) / 1000;
      lastTime = time;
      // Exact critically damped spring, in CSS pixels and seconds. A single
      // notch eases out over about 350 ms with no overshoot at any refresh rate.
      const rate = 18;
      const offset = position - target;
      const step = (velocity + rate * offset) * dt;
      const decay = Math.exp(-rate * dt);
      position = target + (offset + step) * decay;
      velocity = (velocity - rate * step) * decay;
      const settled = Math.abs(target - position) < 0.45;
      if (settled) position = target;
      if (Math.abs(position - lastPaint) >= .5 || settled) {
        window.scrollTo({ top: position, behavior: 'instant' });
        lastPaint = window.scrollY;
      }
      if (settled) stop();
      else frame = requestAnimationFrame(glide);
    }

    function wheel(event) {
      if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey ||
          event.shiftKey || event.altKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
          locked() || event.target.closest?.('textarea, select, input, [contenteditable], .dropdown-menu, .mobile-drawer, .lightbox-modal')) {
        stop();
        return;
      }

      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 24 :
        event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? root.clientHeight : 1;
      const delta = event.deltaY * unit;
      const y = window.scrollY;
      // On a reversal discard the unspent distance in the old direction.
      if (!frame || Math.abs(y - lastPaint) > 1 || (target - position) * delta < 0) {
        stop();
        position = target = lastPaint = y;
        // Include a small initial step even if the first RAF timestamp
        // precedes the wheel event. Subsequent steps follow elapsed time.
        lastTime = performance.now() - 10;
      }
      const limit = root.scrollHeight - root.clientHeight;
      target = Math.max(0, Math.min(limit, target + delta));
      if (!frame && target === y) return;
      event.preventDefault();
      if (!frame) {
        frame = requestAnimationFrame(glide);
      }
    }

    // Opening a drawer or lightbox can interrupt a browser-managed anchor
    // scroll. The compositor may still deliver its last update on the next frame.
    new MutationObserver(() => {
      if (!locked()) return;
      stop();
      const top = window.scrollY;
      window.scrollTo({ top, behavior: 'instant' });
      requestAnimationFrame(() => {
        if (locked() && window.scrollY !== top) window.scrollTo({ top, behavior: 'instant' });
      });
    }).observe(root, { attributes: true, attributeFilter: ['class'] });

    function configure() {
      stop();
      window.removeEventListener('wheel', wheel);
      if (enabled.matches) window.addEventListener('wheel', wheel, { passive: false });
    }

    enabled.addEventListener('change', configure);
    for (const type of ['pointerdown', 'touchstart', 'keydown', 'blur', 'pagehide', 'hashchange']) {
      window.addEventListener(type, stop, { passive: true });
    }
    document.addEventListener('visibilitychange', stop);
    configure();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initPageScroll();
    syncToggleButtons(getSavedTheme());

    document.querySelectorAll('.theme-toggle-btn, .mobile-theme-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(nextTheme);
        try {
          localStorage.setItem(STORAGE_KEY, nextTheme);
        } catch {
          // Ignore storage errors in restricted environments
        }
        syncToggleButtons(nextTheme);
      });
    });

    console.log("Gohar Jahan's Event Management website initialized successfully.");
  });
})();
