(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) return;

  const selectors = [
    '.hero-copy > *',
    '.hero-art',
    '.stats > div',
    '.section-heading',
    '.service-card',
    '.work-card',
    '.review-card',
    '.review-form',
    '.booking-intro > *',
    '.page-wrap > .eyebrow',
    '.page-wrap > h1',
    '.page-wrap > .page-lead',
    '.page-form',
    '.admin-heading',
    '.admin-login',
    '.admin-toolbar',
    '.admin-tabs',
    '.admin-panel'
  ];
  const elements = [...new Set(selectors.flatMap(selector => [...document.querySelectorAll(selector)]))];
  if (!elements.length) return;

  document.body.classList.add('motion-ready');

  elements.forEach((element, index) => {
    element.classList.add('reveal-on-scroll');
    const stagger = index % 4;
    element.style.setProperty('--reveal-delay', (stagger * 75) + 'ms');
  });

  if (!('IntersectionObserver' in window)) {
    elements.forEach(element => element.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      currentObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -35px 0px' });

  elements.forEach(element => observer.observe(element));

  // Also animate cards rendered later from Supabase or from admin actions.
  if ('MutationObserver' in window) {
    const dynamicRoots = ['#workGrid', '#reviewsGrid', '#bookingsList', '#adminWorkList', '#adminReviewsList', '#adminInquiriesList'];
    dynamicRoots.forEach(selector => {
      const root = document.querySelector(selector);
      if (!root) return;
      const mutationObserver = new MutationObserver(records => {
        records.forEach(record => record.addedNodes.forEach(node => {
          if (!(node instanceof HTMLElement) || node.nodeType !== 1) return;
          const candidates = [node, ...node.querySelectorAll('.work-card,.review-card,.admin-item')];
          candidates.filter(item => item.matches?.('.work-card,.review-card,.admin-item')).forEach((item, index) => {
            item.classList.add('reveal-on-scroll');
            item.style.setProperty('--reveal-delay', (index * 70) + 'ms');
            observer.observe(item);
          });
        }));
      });
      mutationObserver.observe(root, { childList: true, subtree: true });
    });
  }

  // Small-screen navigation for the standalone customer pages.
  document.querySelectorAll('[data-motion-menu]').forEach(button => {
    button.addEventListener('click', () => {
      const nav = document.querySelector('.topbar nav');
      if (!nav) return;
      const opened = nav.classList.toggle('open');
      button.setAttribute('aria-expanded', String(opened));
    });
  });

  const hero = document.querySelector('.hero');
  if (hero && window.matchMedia('(pointer: fine)').matches) {
    let frame = 0;
    hero.addEventListener('pointermove', event => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bounds = hero.getBoundingClientRect();
        hero.style.setProperty('--pointer-x', (event.clientX - bounds.left) + 'px');
        hero.style.setProperty('--pointer-y', (event.clientY - bounds.top) + 'px');
      });
    }, { passive: true });
  }
})();