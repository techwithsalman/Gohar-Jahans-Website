(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 769px)');
  const progress = document.createElement('div');
  progress.className = 'scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.append(progress);

  // Headings reveal as a single line of type and stay readable without JS.
  const headings = document.querySelectorAll('main section:not(.hero-scroll-track) .section-title, .page-title');
  const intro = document.querySelector('.editorial-intro-inner');
  const reveals = [...headings, ...(intro ? [intro] : [])];
  if ('IntersectionObserver' in window && !motion.matches) {
    headings.forEach(el => el.classList.add('motion-title'));
    const observer = new IntersectionObserver((entries, instance) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          instance.unobserve(entry.target);
        }
      });
    }, {rootMargin: '0px 0px -5% 0px', threshold: 0});
    reveals.forEach(el => observer.observe(el));
    document.documentElement.classList.add('motion-ready');
  }
  motion.addEventListener('change', () => {
    if (motion.matches) document.documentElement.classList.remove('motion-ready');
  });

  // Only visible media is measured, and no media animation runs on touch sizes.
  const media = document.querySelectorAll('.highlight-card-bg, .gallery-item, .service-card-img-wrap');
  const visible = new Set();
  let raf = 0;
  const paint = () => {
    raf = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    if (motion.matches || !wide.matches) return;
    visible.forEach(el => {
      const box = el.getBoundingClientRect();
      const amount = Math.max(-1, Math.min(1, (innerHeight / 2 - (box.top + box.height / 2)) / innerHeight));
      el.style.setProperty('--parallax', `${(amount * 16).toFixed(1)}px`);
    });
  };
  const schedule = () => { if (!raf && !document.hidden) raf = requestAnimationFrame(paint); };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target));
      schedule();
    }, {rootMargin: '80px'});
    media.forEach(el => observer.observe(el));
  }
  addEventListener('scroll', schedule, {passive:true});
  addEventListener('resize', schedule, {passive:true});
  document.addEventListener('visibilitychange', schedule);
  motion.addEventListener('change', schedule);
  wide.addEventListener('change', () => {
    if (!wide.matches) media.forEach(el => el.style.removeProperty('--parallax'));
    schedule();
  });
  schedule();

  // Gallery cards already open the site's lightbox on click.
  document.querySelectorAll('.gallery-item').forEach(item => {
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.setAttribute('aria-label', `Open ${item.querySelector('img')?.alt || 'gallery image'}`);
    item.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); item.click(); }
    });
  });
})();
