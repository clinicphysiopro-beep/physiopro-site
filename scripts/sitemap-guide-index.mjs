import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';

const site = 'https://physioprotijuana.com';
const markdownContent = /^https:\/\/physioprotijuana\.com\/[a-z\d/_-]*$/;

export async function completePublicGuideIndex(dist) {
  const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
  const canonicals = [...sitemap.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map((match) => match[1].trim());
  if (!canonicals.length || new Set(canonicals).size !== canonicals.length || canonicals.some((url) => !markdownContent.test(url))) {
    throw new Error('Expected a de-duplicated sitemap of canonical clinic URLs');
  }
  const file = path.join(dist, 'llms.txt');
  const existing = (await readFile(file, 'utf8')).trimEnd();
  const linked = new Set([...existing.matchAll(/\]\((https:\/\/physioprotijuana\.com\/[^)\s]*)\)/g)].map((match) => match[1]));
  const missing = canonicals.filter((url) => !linked.has(url));
  const facts = [
    '## Quick answers / Respuestas rápidas',
    '',
    '- **First visit / Primera visita:** $750 MXN for assessment and treatment at the same appointment / $750 MXN por valoración y tratamiento en la misma cita.',
    '- **Where / Dónde:** José María Velasco 2632, Zona Urbana Río Tijuana, 22010 Tijuana, Baja California, México. In-person care is provided in Tijuana, not the U.S.',
    '- **Hours / Horario:** Mon–Fri 07:00–19:00, Sat 07:00–15:00, Sun closed (Tijuana local time).',
    '- **Language and contact / Idioma y contacto:** Spanish or English. Call or send a WhatsApp inquiry to +52 663 487 5859. An inquiry is not a confirmed appointment.',
  ].join('\n');
  const additional = missing.length
    ? '\n\n## Additional canonical pages in the sitemap\n\n' +
      missing.map((url) => {
        const segment = new URL(url).pathname.split('/').filter(Boolean).at(-1) || 'Home';
        const label = segment === 'es' ? 'Inicio' : segment.replace(/-/g, ' ');
        return '- [' + label + '](' + url + ')';
      }).join('\n')
    : '';
  await writeFile(file, existing+'\n\n'+facts+additional+'\n');
  return canonicals.length;
}
