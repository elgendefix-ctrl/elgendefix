(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body;

  if (!reduceMotion) {
    body.classList.add('page-enter');
    requestAnimationFrame(() => body.classList.add('page-enter-active'));
    const selectors = [
      '.hero-copy > *','.hero-art','.stats > div','.section-heading','.service-card',
      '.work-card','.review-card','.review-form','.booking-intro > *',
      '.page-wrap > .eyebrow','.page-wrap > h1','.page-wrap > .page-lead',
      '.page-form','.admin-heading','.admin-login','.admin-toolbar','.admin-tabs','.admin-panel'
    ];
    const elements = [...new Set(selectors.flatMap(selector => [...document.querySelectorAll(selector)]))];
    body.classList.add('motion-ready');
    elements.forEach((element,index) => {
      element.classList.add('reveal-on-scroll');
      element.style.setProperty('--reveal-delay',(index%4*65)+'ms');
    });
    if (!('IntersectionObserver' in window)) elements.forEach(el=>el.classList.add('is-visible'));
    else {
      const observer = new IntersectionObserver((entries,current) => {
        entries.forEach(entry => {
          if(entry.isIntersecting){entry.target.classList.add('is-visible');current.unobserve(entry.target)}
        });
      },{threshold:.12,rootMargin:'0px 0px -35px 0px'});
      elements.forEach(el=>observer.observe(el));
      if ('MutationObserver' in window) {
        ['#workGrid','#reviewsGrid','#bookingsList','#adminWorkList','#adminReviewsList','#adminInquiriesList','#catalogList'].forEach(selector=>{
          const root=document.querySelector(selector);if(!root)return;
          new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
            if(!(node instanceof HTMLElement)||node.nodeType!==1)return;
            [node,...node.querySelectorAll('.work-card,.review-card,.admin-item')].filter(el=>el.matches?.('.work-card,.review-card,.admin-item')).forEach((el,i)=>{
              el.classList.add('reveal-on-scroll');el.style.setProperty('--reveal-delay',(i*55)+'ms');observer.observe(el);
            });
          }))).observe(root,{childList:true,subtree:true});
        });
      }
    }
    document.addEventListener('click',event=>{
      const link=event.target.closest('a[href]');
      if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==='_blank'||link.hasAttribute('download'))return;
      const url=new URL(link.href,location.href);
      if(url.origin!==location.origin||url.pathname===location.pathname||url.hash&&url.pathname===location.pathname)return;
      event.preventDefault();body.classList.add('page-leaving');
      setTimeout(()=>location.href=url.href,145);
    });
    const hero=document.querySelector('.hero');
    if(hero&&window.matchMedia('(pointer:fine)').matches){
      let frame=0;
      hero.addEventListener('pointermove',event=>{
        if(frame)cancelAnimationFrame(frame);
        frame=requestAnimationFrame(()=>{
          const bounds=hero.getBoundingClientRect();
          hero.style.setProperty('--pointer-x',(event.clientX-bounds.left)+'px');
          hero.style.setProperty('--pointer-y',(event.clientY-bounds.top)+'px');
        });
      },{passive:true});
    }
  }

  document.querySelectorAll('[data-motion-menu],.menu-toggle').forEach(button=>{
    button.addEventListener('click',()=>{
      const nav=document.querySelector('.topbar nav');if(!nav)return;
      const opened=nav.classList.toggle('open');
      button.setAttribute('aria-expanded',String(opened));
    });
  });
})();