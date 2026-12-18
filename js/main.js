(function () {
  'use strict';

  // Scroll-aware navbar
  // Desktop: the home page fades the bar in on scroll; other pages keep it solid.
  // Phones and tablets: every page fades the bar in once the content scrolls under it.
  const nav = document.getElementById('site-nav');
  if (nav) {
    const isHome = document.body.classList.contains('page-home');
    // On desktop the home page scrolls inside #page-snap; on small screens the window scrolls.
    const snapContainer = document.getElementById('page-snap');
    const smallScreen = window.matchMedia('(max-width: 900px)');

    const updateNav = () => {
      const pos = Math.max(window.scrollY, snapContainer ? snapContainer.scrollTop : 0);
      const alwaysSolid = !isHome && !smallScreen.matches;
      nav.classList.toggle('scrolled', alwaysSolid || pos > 20);
    };

    window.addEventListener('scroll', updateNav, { passive: true });
    if (snapContainer) snapContainer.addEventListener('scroll', updateNav, { passive: true });
    smallScreen.addEventListener('change', updateNav);
    updateNav();
  }

  // Expose the fixed footer's real height (it grows when its content wraps on phones)
  // so pages can keep their last content clear of it.
  const footer = document.querySelector('.site-footer');
  if (footer) {
    const setFooterHeight = () =>
      document.documentElement.style.setProperty('--footer-height', `${footer.offsetHeight}px`);
    setFooterHeight();
    if ('ResizeObserver' in window) new ResizeObserver(setFooterHeight).observe(footer);
  }

  // Mobile nav toggle
  const burger = document.getElementById('burger');
  const mobileNav = document.getElementById('mobile-nav');
  const body = document.body;

  if (burger && mobileNav) {
    burger.addEventListener('click', () => {
      const open = mobileNav.classList.toggle('open');
      burger.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
      body.classList.toggle('no-scroll', open);
    });

    mobileNav.querySelectorAll('.mobile-nav__link').forEach(link => {
      link.addEventListener('click', () => {
        mobileNav.classList.remove('open');
        burger.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
        body.classList.remove('no-scroll');
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mobileNav.classList.contains('open')) {
        mobileNav.classList.remove('open');
        burger.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
        body.classList.remove('no-scroll');
        burger.focus();
      }
    });
  }

  // Scroll reveal via IntersectionObserver
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && reveals.length) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });

    reveals.forEach(el => observer.observe(el));
  } else {
    reveals.forEach(el => el.classList.add('visible'));
  }

})();
