/**
 * GOHAR JAHAN'S EVENT MANAGEMENT - TESTIMONIAL SLIDER MODULE
 * Lightweight, accessible, responsive touch & click carousel
 */

document.addEventListener('DOMContentLoaded', () => {
  const trackWrapper = document.querySelector('.testimonials-track-wrapper') || document.querySelector('.testimonial-slider-container');
  const track = document.querySelector('.testimonials-track');
  const cards = document.querySelectorAll('.testimonial-card');
  const prevBtn = document.querySelector('.slider-btn.prev-btn') || document.querySelector('.slider-btn.prev');
  const nextBtn = document.querySelector('.slider-btn.next-btn') || document.querySelector('.slider-btn.next');
  const dotsContainer = document.querySelector('.slider-dots');

  if (!track || cards.length === 0) return;

  let currentIndex = 0;
  let cardsPerView = 3;
  let autoPlayTimer = null;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let inView = !('IntersectionObserver' in window);
  let hovered = false;

  // 1. Calculate items per view
  const updateCardsPerView = () => {
    if (window.innerWidth <= 768) {
      cardsPerView = 1;
    } else if (window.innerWidth <= 1024) {
      cardsPerView = 2;
    } else {
      cardsPerView = 3;
    }
  };

  const getMaxIndex = () => Math.max(0, cards.length - cardsPerView);

  // 2. Generate and update pagination dots
  const renderDots = () => {
    if (!dotsContainer) return;
    dotsContainer.innerHTML = '';
    const maxIdx = getMaxIndex();

    for (let i = 0; i <= maxIdx; i++) {
      const dot = document.createElement('button');
      dot.classList.add('slider-dot');
      dot.setAttribute('aria-label', `Go to slide ${i + 1}`);
      if (i === currentIndex) dot.classList.add('active');
      dot.addEventListener('click', () => {
        goToSlide(i);
        startAutoPlay();
      });
      dotsContainer.appendChild(dot);
    }
  };

  const updateDots = () => {
    const dots = dotsContainer?.querySelectorAll('.slider-dot');
    dots?.forEach((dot, index) => {
      dot.classList.toggle('active', index === currentIndex);
    });
  };

  // 3. Move track to index
  const updateSliderPosition = (smooth = true) => {
    const maxIdx = getMaxIndex();
    if (currentIndex > maxIdx) currentIndex = maxIdx;
    if (currentIndex < 0) currentIndex = 0;

    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const cardWidth = cards[0].getBoundingClientRect().width;
    const offset = currentIndex * (cardWidth + gap);

    track.style.transition = smooth && !motion.matches ? 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    track.style.transform = `translateX(-${offset}px)`;
    cards.forEach((card, i) => {
      card.inert = i < currentIndex || i >= currentIndex + cardsPerView;
    });
    updateDots();
  };

  const goToSlide = (index) => {
    currentIndex = index;
    updateSliderPosition(true);
  };

  const nextSlide = () => {
    const maxIdx = getMaxIndex();
    currentIndex = currentIndex < maxIdx ? currentIndex + 1 : 0;
    updateSliderPosition(true);
  };

  const prevSlide = () => {
    const maxIdx = getMaxIndex();
    currentIndex = currentIndex > 0 ? currentIndex - 1 : maxIdx;
    updateSliderPosition(true);
  };

  // 4. Attach button listeners
  prevBtn?.addEventListener('click', () => {
    prevSlide();
    startAutoPlay();
  });

  nextBtn?.addEventListener('click', () => {
    nextSlide();
    startAutoPlay();
  });

  // 5. Autoplay Timer (every 4.8s)
  const startAutoPlay = () => {
    stopAutoPlay();
    if (!inView || hovered || isSwiping || document.hidden || motion.matches || !getMaxIndex()) return;
    autoPlayTimer = setInterval(nextSlide, 4800);
  };

  const stopAutoPlay = () => {
    if (autoPlayTimer) {
      clearInterval(autoPlayTimer);
      autoPlayTimer = null;
    }
  };

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      startAutoPlay();
    }).observe(trackWrapper || track);
  }
  document.addEventListener('visibilitychange', startAutoPlay);
  motion.addEventListener('change', startAutoPlay);
  trackWrapper?.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') {
      hovered = true;
      stopAutoPlay();
    }
  });
  trackWrapper?.addEventListener('pointerleave', () => {
    hovered = false;
    startAutoPlay();
  });

  // 6. Touch & Swipe Gestures on Mobile
  let startX = 0;
  let startY = 0;
  let isSwiping = false;

  track.addEventListener('touchstart', (e) => {
    stopAutoPlay();
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    isSwiping = e.touches.length === 1;
  }, { passive: true });

  track.addEventListener('touchcancel', () => {
    isSwiping = false;
    startAutoPlay();
  }, { passive: true });

  track.addEventListener('touchend', (e) => {
    const diff = startX - e.changedTouches[0].clientX;
    const vertical = startY - e.changedTouches[0].clientY;
    if (isSwiping && Math.abs(diff) > Math.max(45, Math.abs(vertical))) {
      if (diff > 0) nextSlide();
      else prevSlide();
    }
    isSwiping = false;
    startAutoPlay();
  }, { passive: true });

  // 7. Handle Resize
  let resizeTimeout;
  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (width === window.innerWidth) return;
    width = window.innerWidth;
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
      const prevPerView = cardsPerView;
      updateCardsPerView();
      updateSliderPosition(false);
      if (prevPerView !== cardsPerView) renderDots();
      startAutoPlay();
    }, 150);
  });

  // Initialize
  updateCardsPerView();
  renderDots();
  updateSliderPosition(false);
  startAutoPlay();
});

