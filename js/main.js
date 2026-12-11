(function () {
  'use strict';

  // Scroll-aware navbar
  const nav = document.getElementById('site-nav');
  if (nav) {
    const isHome = document.body.classList.contains('page-home');
    if (isHome) {
      const snapContainer = document.getElementById('page-snap');
      const scrollSource = snapContainer || window;
      const onScroll = () => {
        const pos = snapContainer ? snapContainer.scrollTop : window.scrollY;
        nav.classList.toggle('scrolled', pos > 20);
      };
      scrollSource.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    } else {
      nav.classList.add('scrolled');
    }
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
