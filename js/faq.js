/**
 * GOHAR JAHAN'S EVENT MANAGEMENT - FAQ ACCORDION MODULE
 * Handles accessible expanding & collapsing of FAQ items with smooth animations
 */

document.addEventListener('DOMContentLoaded', () => {
  const faqItems = document.querySelectorAll('.faq-item');

  faqItems.forEach((item, index) => {
    const header = item.querySelector('.faq-header') || item.querySelector('.faq-question');
    const body = item.querySelector('.faq-body') || item.querySelector('.faq-answer');

    if (!header || !body) return;

    // Accessibility attributes
    body.id ||= 'answer-' + index;
    header.setAttribute('aria-controls', body.id);
    header.setAttribute('role', 'button');
    header.setAttribute('aria-expanded', 'false');
    header.setAttribute('tabindex', '0');

    const toggleItem = () => {
      const isActive = item.classList.contains('active');

      // Close all other items (strictly only one open at a time)
      faqItems.forEach(otherItem => {
        if (otherItem !== item && otherItem.classList.contains('active')) {
          otherItem.classList.remove('active');
          const otherHeader = otherItem.querySelector('.faq-header') || otherItem.querySelector('.faq-question');
          const otherBody = otherItem.querySelector('.faq-body') || otherItem.querySelector('.faq-answer');
          otherHeader?.setAttribute('aria-expanded', 'false');
          if (otherBody) otherBody.style.maxHeight = null;
        }
      });

      // Toggle current item
      if (isActive) {
        item.classList.remove('active');
        header.setAttribute('aria-expanded', 'false');
        body.style.maxHeight = null;
      } else {
        item.classList.add('active');
        header.setAttribute('aria-expanded', 'true');
        body.style.maxHeight = (body.scrollHeight + 10) + 'px';
      }
    };

    header.addEventListener('click', toggleItem);
    if (header.tagName === 'BUTTON') return;
    header.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleItem();
      }
    });
  });

  // Re-measure wrapped answers when the font loads or the columns resize.
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(entries => {
      for (const { target } of entries) {
        const body = target.parentElement;
        if (body.closest('.faq-item.active')) body.style.maxHeight = body.scrollHeight + 10 + 'px';
      }
    });
    document.querySelectorAll('.faq-body p, .faq-answer p').forEach(p => observer.observe(p));
  }

  // Open first item by default if available
  if (faqItems.length > 0) {
    const firstItem = faqItems[0];
    const firstHeader = firstItem.querySelector('.faq-header') || firstItem.querySelector('.faq-question');
    const firstBody = firstItem.querySelector('.faq-body') || firstItem.querySelector('.faq-answer');
    
    firstItem.classList.add('active');
    firstHeader?.setAttribute('aria-expanded', 'true');
    if (firstBody) firstBody.style.maxHeight = (firstBody.scrollHeight + 10) + 'px';
  }
});

