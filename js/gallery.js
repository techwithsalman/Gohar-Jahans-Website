/**
 * GOHAR JAHAN'S EVENT MANAGEMENT - GALLERY & LIGHTBOX MODULE
 * Category filtering and full-screen lightbox modal
 */

document.addEventListener('DOMContentLoaded', () => {
  const filterBtns = document.querySelectorAll('.filter-btn');
  const galleryItems = document.querySelectorAll('.gallery-item');
  const lightbox = document.querySelector('.lightbox-modal');
  const lightboxImg = lightbox?.querySelector('.lightbox-img');
  const lightboxCaption = lightbox?.querySelector('.lightbox-caption');
  const lightboxClose = lightbox?.querySelector('.lightbox-close');

  const grid = document.querySelector('.gallery-grid');
  let opener;

  const filterGallery = (active) => {
    const category = active.dataset.filter || 'all';
    grid?.classList.toggle('is-filtered', category !== 'all');
    filterBtns.forEach(btn => {
      btn.classList.toggle('active', btn === active);
      btn.setAttribute('aria-pressed', String(btn === active));
    });
    // No delayed display changes. A second click always wins immediately.
    galleryItems.forEach(item => {
      const tags = (item.dataset.category || '').split(/\s+/);
      item.hidden = category !== 'all' && !tags.includes(category);
    });
  };
  filterBtns.forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.classList.contains('active')));
    btn.addEventListener('click', () => filterGallery(btn));
  });

  // 2. Lightbox Modal
  galleryItems.forEach(item => {
    item.addEventListener('click', () => {
      const img = item.querySelector('img');
      const title = item.querySelector('.gallery-item-title')?.textContent || img?.alt || 'Signature Event';

      if (img && lightbox && lightboxImg) {
        opener = item;
        lightboxImg.src = img.currentSrc || img.src;
        lightboxImg.alt = title;
        if (lightboxCaption) lightboxCaption.textContent = title;
        lightbox.classList.add('active');
        document.documentElement.classList.add('lightbox-open');
        lightboxClose?.focus({ preventScroll: true });
      }
    });
  });

  const closeLightbox = () => {
    lightbox?.classList.remove('active');
    document.documentElement.classList.remove('lightbox-open');
    opener?.focus({ preventScroll: true });
    opener = null;
  };

  lightboxClose?.addEventListener('click', closeLightbox);
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) {
      closeLightbox();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && lightbox?.classList.contains('active')) {
      e.preventDefault();
      lightboxClose?.focus({ preventScroll: true });
    }
    if (e.key === 'Escape' && lightbox?.classList.contains('active')) {
      closeLightbox();
    }
  });
});
