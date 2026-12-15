(() => {
  'use strict';
  const button = document.querySelector('[data-load-clinic-map]');
  const panel = document.querySelector('[data-clinic-map]');
  if (!button || !panel) return;
  let url;
  try { url = new URL(panel.dataset.mapUrl); } catch { return; }
  if (url.origin !== 'https://www.google.com' || url.pathname !== '/maps/embed') return;
  button.hidden = false;
  button.style.removeProperty("display");
  button.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.title = panel.dataset.mapTitle;
    frame.referrerPolicy = 'no-referrer';
    frame.style.cssText = 'display:block;width:100%;height:320px;border:0;margin-top:1rem';
    panel.hidden = false;
    frame.src = url.href;
    panel.replaceChildren(frame);
    button.setAttribute('aria-disabled', 'true');
  }, { once: true });
})();
