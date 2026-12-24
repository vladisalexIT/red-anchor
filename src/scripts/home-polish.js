const EASE_DELAY_STEP = 120;

const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const desktop = window.matchMedia('(min-width: 1024px)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

/* Появления по скроллу (ТЗ 1.14): +100px → 0, opacity 0 → 1, 1s, cubic-bezier(0,0,0,1). */
function initReveal() {
  const groups = document.querySelectorAll(
    '.home-scene__sequence > section, .home-catalog, .home-questions',
  );
  const selector = [
    '[data-home-reveal-item]',
    '.home-technologies__title',
    '.home-technologies__item',
    '.home-quality__title',
    '.home-quality__item',
    '.home-partner__title',
    '.home-partner__description',
    '.home-partner__item',
    '.home-section-link',
    '.home-catalog__title',
    '.home-catalog__name',
    '.home-catalog__visual',
    '.home-questions__container',
  ].join(', ');

  const targets = [];

  groups.forEach((group) => {
    const items = [...group.querySelectorAll(selector)].filter(
      (item) => !item.parentElement?.closest('[data-home-reveal-item]'),
    );

    items.sort((a, b) => Number(a.dataset.revealOrder ?? 0) - Number(b.dataset.revealOrder ?? 0));
    items.forEach((item) => targets.push(item));
  });

  if (motion.matches || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .map((entry) => entry.target)
        .sort((a, b) => targets.indexOf(a) - targets.indexOf(b));

      visible.forEach((target, index) => {
        target.style.transitionDelay = `${index * EASE_DELAY_STEP}ms`;
        target.classList.add('is-visible');
        observer.unobserve(target);
        target.addEventListener(
          'transitionend',
          () => target.style.removeProperty('transition-delay'),
          { once: true },
        );
      });
    },
    { rootMargin: '0px 0px 100px 0px', threshold: 0 },
  );

  targets.forEach((target) => {
    target.setAttribute('data-home-reveal', '');
    observer.observe(target);
  });

  document.addEventListener('focusin', (event) => {
    if (!(event.target instanceof Element)) return;
    const item = event.target.closest('[data-home-reveal]');
    if (item) {
      item.classList.add('is-visible');
      observer.unobserve(item);
    }
  });

  motion.addEventListener('change', () => {
    if (!motion.matches) return;
    observer.disconnect();
    targets.forEach((target) => target.classList.add('is-visible'));
  });
}

/* Параллакс: data-parallax — путь в px на десктопе, data-parallax-mobile — на мобилке. */
function initParallax() {
  const layers = [...document.querySelectorAll('[data-parallax]')];

  if (!layers.length) return;

  let raf = 0;

  const render = () => {
    raf = 0;
    const viewport = window.innerHeight;

    layers.forEach((layer) => {
      const range = Number(
        desktop.matches ? layer.dataset.parallax : (layer.dataset.parallaxMobile ?? 0),
      );

      if (motion.matches || !range) {
        layer.style.removeProperty('translate');
        return;
      }

      const box = (layer.parentElement ?? layer).getBoundingClientRect();

      if (box.bottom < -200 || box.top > viewport + 200) return;

      const progress = Math.min(1, Math.max(0, (viewport - box.top) / (viewport + box.height)));

      layer.style.translate = `0 ${((0.5 - progress) * range).toFixed(2)}px`;
    });
  };

  const request = () => {
    if (!raf) raf = window.requestAnimationFrame(render);
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  desktop.addEventListener('change', request);
  motion.addEventListener('change', request);
  render();
}

function initHeroFocus() {
  const hero = document.querySelector('[data-home-hero]');
  const scene = hero?.closest('[data-home-scene]');

  if (!hero || !scene) return;

  hero.addEventListener('pointermove', (event) => {
    if (!finePointer.matches || motion.matches || !desktop.matches || window.scrollY > 40) {
      scene.removeAttribute('data-home-focus');
      return;
    }

    const rect = hero.getBoundingClientRect();
    scene.dataset.homeFocus = event.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
  });

  hero.addEventListener('pointerleave', () => scene.removeAttribute('data-home-focus'));
  window.addEventListener('scroll', () => scene.removeAttribute('data-home-focus'), {
    passive: true,
  });
}

/* Фото под курсором у тезисов «Надёжный партнёр» (ТЗ 2.8). */
function initPartnerPreview() {
  const section = document.querySelector('[data-partner]');
  const preview = section?.querySelector('[data-partner-preview]');
  const image = preview?.querySelector('[data-partner-preview-image]');

  if (!section || !preview || !image) return;

  let targetX = 0;
  let targetY = 0;
  let x = 0;
  let y = 0;
  let raf = 0;

  const loop = () => {
    x += (targetX - x) * 0.18;
    y += (targetY - y) * 0.18;
    preview.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

    raf =
      Math.abs(targetX - x) > 0.5 || Math.abs(targetY - y) > 0.5
        ? window.requestAnimationFrame(loop)
        : 0;
  };

  const place = (event) => {
    const rect = section.getBoundingClientRect();
    targetX = Math.max(
      0,
      Math.min(
        rect.width - preview.offsetWidth,
        event.clientX - rect.left - preview.offsetWidth / 2,
      ),
    );
    targetY = event.clientY - rect.top - preview.offsetHeight / 2;
  };

  section.querySelectorAll('[data-partner-image]').forEach((item) => {
    item.addEventListener('pointerenter', (event) => {
      if (!finePointer.matches || !desktop.matches || motion.matches) return;

      if (image.getAttribute('src') !== item.dataset.partnerImage) {
        image.src = item.dataset.partnerImage;
      }

      place(event);

      if (!preview.classList.contains('is-visible')) {
        x = targetX;
        y = targetY;
      }

      preview.classList.add('is-visible');
      if (!raf) raf = window.requestAnimationFrame(loop);
    });

    item.addEventListener('pointermove', (event) => {
      if (!preview.classList.contains('is-visible')) return;
      place(event);
      if (!raf) raf = window.requestAnimationFrame(loop);
    });

    item.addEventListener('pointerleave', () => {
      preview.classList.remove('is-visible');
    });
  });
}

/* Попап с видео (ТЗ 2.5): при закрытии видео останавливается. */
function initVideoDialog() {
  const dialog = document.querySelector('[data-video-dialog]');
  const video = dialog?.querySelector('video');

  if (!dialog || !video || typeof dialog.showModal !== 'function') return;

  let trigger = null;

  document.querySelectorAll('[data-video-open]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || dialog.open) return;
      event.preventDefault();
      trigger = link;

      if (!video.src) video.src = video.dataset.videoSrc ?? link.href;

      dialog.showModal();
      document.body.classList.add('has-dialog-open');
      void video.play().catch(() => {});
    });
  });

  dialog.querySelector('[data-video-close]')?.addEventListener('click', () => dialog.close());

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (!document.querySelector('dialog[open]')) document.body.classList.remove('has-dialog-open');
    trigger?.focus();
  });
}

function initHomePolish() {
  if (!document.querySelector('[data-home-scene]')) return;

  initReveal();
  initParallax();
  initPartnerPreview();
  initVideoDialog();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHomePolish, { once: true });
} else {
  initHomePolish();
}
