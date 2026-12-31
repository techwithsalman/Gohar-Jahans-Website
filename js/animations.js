/**
 * GOHAR JAHAN'S EVENT MANAGEMENT - ANIMATIONS MODULE
 * IntersectionObserver for scroll reveals, animated number counters & video embeds
 */

document.addEventListener('DOMContentLoaded', () => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // 1. Auto-apply stagger classes to card groups if not explicitly set
  const staggerContainers = document.querySelectorAll('.grid-3, .grid-4, .corporate-subservices, .gallery-grid');
  staggerContainers.forEach(container => {
    const items = container.querySelectorAll('.service-card, .highlight-card, .process-card, .blog-card, .gallery-item, .subservice-item');
    items.forEach((item, index) => {
      if (!item.classList.contains('reveal-on-scroll') && !item.classList.contains('reveal')) {
        item.classList.add('reveal-on-scroll');
      }
      const delayClass = `delay-${((index % 4) + 1) * 100}`;
      if (![...item.classList].some(c => c.startsWith('delay-'))) {
        item.classList.add(delayClass);
      }
    });
  });

  // 2. Scroll Reveal Observer
  const revealElements = document.querySelectorAll('.reveal-on-scroll, .reveal, .reveal-left, .reveal-right, .reveal-scale, .img-reveal-wrap');

  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          observer.unobserve(entry.target);
        }
      });
    }, {
      root: null,
      threshold: 0,
      rootMargin: '160px 0px'
    });

    revealElements.forEach(el => revealObserver.observe(el));
  } else {
    // Fallback for older browsers
    revealElements.forEach(el => el.classList.add('revealed'));
  }

  // 3. Animated Number Counters
  const counters = document.querySelectorAll('.counter-number');

  if (counters.length > 0 && !reducedMotion.matches && 'IntersectionObserver' in window) {
    const counterObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const counter = entry.target;
          const target = parseInt(counter.getAttribute('data-target') || '0', 10);
          const suffix = counter.getAttribute('data-suffix') || '';
          const duration = 1600; // ms
          const startTime = performance.now();

          const updateCounter = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // Easing out cubic
            const easeProgress = 1 - Math.pow(1 - progress, 3);
            const currentVal = Math.floor(easeProgress * target);

            const value = currentVal + suffix;
            if (counter.textContent !== value) counter.textContent = value;

            if (progress < 1) {
              requestAnimationFrame(updateCounter);
            }
          };

          requestAnimationFrame(updateCounter);
          observer.unobserve(counter);
        }
      });
    }, { threshold: 0.4 });

    counters.forEach(c => counterObserver.observe(c));
  }

  // 4. YouTube Video Embed Trigger
  const videoPosters = document.querySelectorAll('.tce-founder-media__poster, .reel-play-btn, .video-play-trigger');
  videoPosters.forEach(poster => {
    if (poster.getAttribute('role') === 'button') {
      poster.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          poster.click();
        }
      });
    }
    poster.addEventListener('click', () => {
      const container = poster.closest('.video-container') || poster.parentElement;
      const videoId = container?.getAttribute('data-video-id') || 'zpPYeW-XMSI';

      if (container) {
        container.innerHTML = `
          <iframe 
            src="https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&controls=1&rel=0&playsinline=1" 
            title="Gohar Jahan's Event Management Reel" 
            style="width:100%;height:100%;border:none;border-radius:inherit;"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
            allowfullscreen>
          </iframe>
        `;
      }
    });
  });
});

