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