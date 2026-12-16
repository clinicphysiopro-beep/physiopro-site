import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

// Only the two canonical homepages and condition documents use this optimization.
// The /en/ alias redirects to /. Travel guides already have inline template styles.
const fonts = `@font-face{font-family:Montserrat;src:url("/static/clinical-fonts/montserrat-latin.woff2") format("woff2");font-weight:100 900;font-display:optional}@font-face{font-family:Manrope;src:url("/static/clinical-fonts/manrope-latin.woff2") format("woff2");font-weight:200 800;font-display:optional}`;
const stableHero = `#hero.hero .hero-photo>picture{display:contents}#hero.hero::after{background-image:url("/static/images/v3/gym-organic.webp")} #hero.hero .hero-reveal,#hero.hero .h1-line{opacity:1;transform:none;animation:none;clip-path:none}@media(max-width:640px){#hero.hero::after{background-image:url("/static/images/v3/gym-organic-mobile.webp")}}`;
const spanishBackdrop = `@media(max-width:640px){#hero.hero:not(.organic-photo-loaded)::after{background-image:none}}`;
const startup = `<script>
(() => {
  let initialized = false;
  const start = () => {
    if (initialized) return;
    initialized = true;
    document.removeEventListener('focusin', focusForm);
    for (const src of [
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
      "https://www.googletagmanager.com/gtag/js?id=G-PXDTD1M7WK"
    ]) {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      document.head.append(script);
    }
  };
  function focusForm(event) { if (event.target.closest('form')) start(); }
  document.addEventListener('focusin', focusForm);
  window.addEventListener('load', () => {
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1000 });
    else setTimeout(start, 0);
  }, { once:true });
})();
</script>`;
// The Spanish foreground image is the first-fold focal point. Start its
// request ahead of script/CSS, then load enhancement styles before interaction.
const prioritizeSpanishPhoto = (href) => `<script>
(() => {
  let started = false;
  const enhance = () => {
    if (started) return;
    started = true;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = ${JSON.stringify(href)};
    document.head.append(link);
    for (const event of ['pointerdown','focusin','wheel','touchmove']) {
      document.removeEventListener(event, enhance, true);
    }
  };
  function photoReady(event) {
    if (event.target.matches?.('#hero .hero-photo img')) {
      event.target.closest('#hero').classList.add('organic-photo-loaded');
      document.removeEventListener('load', photoReady, true);
      document.removeEventListener('error', photoReady, true);
      enhance();
    }
  }
  document.addEventListener('load', photoReady, true);
  document.addEventListener('error', photoReady, true);
  for (const event of ['pointerdown','focusin','wheel','touchmove']) {
    document.addEventListener(event, enhance, {capture:true, passive:true, once:true});
  }
  window.addEventListener('load', enhance, {once:true});
})();
</script>`;
const spanishPreload = `<link rel="preload" as="image" href="/static/images/v3/gym-organic.webp" type="image/webp" media="(min-width: 641px)" fetchpriority="high">`;
export async function optimizeOrganicRenderPath(dist) {
  for (const lang of ['en', 'es']) {
    const directory = path.join(dist, lang);
    const docs = await readdir(directory, {withFileTypes:true});
    for (const doc of docs) {
      if (!doc.isFile() || !doc.name.endsWith('.html')) continue;
      const file = path.join(directory, doc.name);
      const html = await readFile(file, 'utf8');
      if (!html.includes('<body class="pp-phase">')) continue;
      await writeFile(file, await adapt(html, 'clinical'));
    }
  }
  const pricing = path.join(dist, 'es/precio-fisioterapia-tijuana.html');
  await writeFile(pricing, await adapt(await readFile(pricing, 'utf8'), 'pricing'));
  for (const rel of ['index.html','es/index.html']) {
    const file = path.join(dist, rel);
    await writeFile(file, await adapt(await readFile(file, 'utf8'), 'home'));
  }
}
async function adapt(html, template) {
  const shared = /<link rel="stylesheet" href="([^"]*\/static\/website\.css)">/;
  if (!shared.test(html)) throw new Error(`Missing expected stylesheet: ${template}`);
  const critical = await readFile(new URL(`../release/organic-critical/${template}.css`, import.meta.url),'utf8');
  const spanishPhoto = template === 'home' && html.includes('<figure class="hero-photo reveal">');
  const originalBytes = spanishPhoto ? gzipSync(html).byteLength : 0;
  const mobileSource = spanishPhoto
    ? 'data:image/webp;base64,' + (await readFile(new URL('../static/images/v3/gym-organic-mobile.webp', import.meta.url))).toString('base64')
    : '/static/images/v3/gym-organic-mobile.webp';
  html = html.replace(shared, (tag, href)=>`<style data-organic-critical>${template==='home'?fonts:''}\n${critical}</style>${spanishPhoto ? prioritizeSpanishPhoto(href) : `<link rel="stylesheet" href="${href}" media="print" onload="this.media='all'">`}<noscript>${tag}</noscript>`);
  if (template==='home') {
    html = html.replace(/<script[^>]+src="https:\/\/(?:challenges\.cloudflare\.com\/turnstile|www\.googletagmanager\.com\/gtag)[^"]*"[^>]*><\/script>/g,'')
      .replace(/^\s*<link[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/gm,'')
      .replace(/^\s*<link[^>]*rel="preload"[^>]*\/gym\.jpg"[^>]*>/gm,'')
      // The Spanish homepage also renders the photo as a foreground figure.
      // Match the backdrop media breakpoint so both can reuse the same request.
      .replace(/<figure class="hero-photo reveal">(\s*)<img src="[^"]*\/gym\.jpg"([^>]+)>/,
        (_, space, attributes) => `<figure class="hero-photo">${space}<picture><source media="(max-width: 640px)" srcset="${mobileSource}" type="image/webp"><img src="/static/images/v3/gym-organic.webp"${attributes}></picture>`)
      .replace('</head>',`<style>${stableHero}${spanishPhoto ? spanishBackdrop : ''}</style>${spanishPhoto ? '<noscript><style>@media(max-width:640px){#hero.hero:not(.organic-photo-loaded)::after{background-image:url("/static/images/v3/gym-organic-mobile.webp")}}</style></noscript>' : ''}${startup}</head>`)
      .replace(/<script src="([^"]*\/static\/website\.js)">/,'<script defer src="$1">');
  }
  if (spanishPhoto) {
    html = html.replace(/(<meta name="viewport"[^>]*>)/, `$1${spanishPreload}`);
    const externalHero = html.replace(mobileSource, '/static/images/v3/gym-organic-mobile.webp');
    if (gzipSync(html).byteLength - gzipSync(externalHero).byteLength > 30_000 || gzipSync(html).byteLength - originalBytes > 38_000) {
      throw new Error('Spanish responsive inlining exceeded its CSS/image byte budget');
    }
  }
  return html;
}
