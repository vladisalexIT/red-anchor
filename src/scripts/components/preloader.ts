function hidePreloader(): void {
  const preloader = document.querySelector<HTMLElement>('.preloader');

  if (!preloader) {
    return;
  }

  window.setTimeout(() => {
    preloader.classList.add('is-hidden');
    document.body.classList.add('mainAnimatedClass');
  }, 1200);
}

if (document.readyState === 'complete') {
  hidePreloader();
} else {
  window.addEventListener('load', hidePreloader, { once: true });
}
