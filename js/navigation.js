/**
 * GOHAR JAHAN'S EVENT MANAGEMENT - NAVIGATION MODULE
 * Handles sticky navbar, mobile hamburger drawer, and mobile submenu toggles.
 */

document.addEventListener('DOMContentLoaded', () => {
  const header = document.querySelector('.site-header');
  const mobileToggle = document.querySelector('.mobile-toggle');
  const mobileDrawer = document.querySelector('.mobile-drawer');
  const mobileOverlay = document.querySelector('.mobile-drawer-overlay');
  const mobileSubmenuToggles = document.querySelectorAll('.mobile-submenu-toggle');

  // Only update the fixed header when crossing its threshold.
  const handleScroll = () => {
    header?.classList.toggle('scrolled', window.scrollY > 40);
  };

  window.addEventListener('scroll', handleScroll, { passive: true });
  window.addEventListener('pageshow', handleScroll);
  handleScroll();

  // 2. Mobile Drawer Open/Close
  const setDrawerOpen = (open) => {
    mobileToggle?.classList.toggle('active', open);
    mobileToggle?.setAttribute('aria-expanded', String(open));
    mobileDrawer?.classList.toggle('open', open);
    mobileOverlay?.classList.toggle('active', open);
    document.documentElement.classList.toggle('drawer-open', open);
  };
  const closeDrawer = () => setDrawerOpen(false);

  mobileToggle?.addEventListener('click', () => {
    setDrawerOpen(!mobileDrawer?.classList.contains('open'));
  });

  closeDrawer();
  mobileOverlay?.addEventListener('click', closeDrawer);
  mobileDrawer?.addEventListener('click', (event) => {
    if (event.target.closest('a[href]:not(.mobile-submenu-toggle)')) closeDrawer();
  });
  window.matchMedia('(max-width: 1024px)').addEventListener('change', closeDrawer);

  // Close drawer on escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mobileDrawer?.classList.contains('open')) {
      closeDrawer();
    }
  });

  // 3. Mobile Submenu Accordion
  mobileSubmenuToggles.forEach(toggle => {
    toggle.addEventListener('click', (e) => {
      e.preventDefault();
      const parent = toggle.closest('.mobile-nav-item');
      const submenu = parent?.querySelector('.mobile-submenu');
      const icon = toggle.querySelector('svg');

      if (submenu) {
        const isOpen = submenu.classList.contains('expanded');
        if (isOpen) {
          submenu.classList.remove('expanded');
          if (icon) icon.style.transform = 'rotate(0deg)';
        } else {
          submenu.classList.add('expanded');
          if (icon) icon.style.transform = 'rotate(180deg)';
        }
      }
    });
  });
});
