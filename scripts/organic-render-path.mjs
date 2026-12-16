import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Only the two canonical homepages and condition documents use this optimization.
// The /en/ alias redirects to /. Travel guides already have inline template styles.
const fonts = `@font-face{font-family:Montserrat;src:url("/static/clinical-fonts/montserrat-latin.woff2") format("woff2");font-weight:100 900;font-display:optional}@font-face{font-family:Manrope;src:url("/static/clinical-fonts/manrope-latin.woff2") format("woff2");font-weight:200 800;font-display:optional}`;
const stableHero = `#hero.hero .hero-photo>picture{display:contents}#hero.hero::after{background-image:url("/static/images/v3/gym-organic.webp")} #hero.hero .hero-reveal,#hero.hero .h1-line{opacity:1;transform:none;animation:none;clip-path:none}@media(max-width:640px){#hero.hero::after{background-image:url("/static/images/v3/gym-organic-mobile.webp")}}`;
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
  for (const rel of ['index.html','es/index.html']) {
    const file = path.join(dist, rel);
    await writeFile(file, await adapt(await readFile(file, 'utf8'), 'home'));
  }
}
async function adapt(html, template) {
  const shared = /<link rel="stylesheet" href="([^"]*\/static\/website\.css)">/;
  if (!shared.test(html)) throw new Error(`Missing expected stylesheet: ${template}`);
  const critical = await readFile(new URL(`../release/organic-critical/${template}.css`, import.meta.url),'utf8');
  html = html.replace(shared, (tag, href)=>`<style data-organic-critical>${template==='home'?fonts:''}\n${critical}</style><link rel="stylesheet" href="${href}" media="print" onload="this.media='all'"><noscript>${tag}</noscript>`);
  if (template==='home') {
    html = html.replace(/<script[^>]+src="https:\/\/(?:challenges\.cloudflare\.com\/turnstile|www\.googletagmanager\.com\/gtag)[^"]*"[^>]*><\/script>/g,'')
      .replace(/^\s*<link[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/gm,'')
      .replace(/^\s*<link[^>]*rel="preload"[^>]*\/gym\.jpg"[^>]*>/gm,'')
      // The Spanish homepage also renders the photo as a foreground figure.
      // Match the backdrop media breakpoint so both can reuse the same request.
      .replace(/<figure class="hero-photo reveal">(\s*)<img src="[^"]*\/gym\.jpg"([^>]+)>/,
        (_, space, attributes) => `<figure class="hero-photo">${space}<picture><source media="(max-width: 640px)" srcset="/static/images/v3/gym-organic-mobile.webp" type="image/webp"><img src="/static/images/v3/gym-organic.webp"${attributes}></picture>`)
      .replace('</head>',`<style>${stableHero}</style>${startup}</head>`)
      .replace(/<script src="([^"]*\/static\/website\.js)">/,'<script defer src="$1">');
  }
  return html;
}
