
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const routes=["es/fuerza-y-acondicionamiento","es/fuerza-y-acondicionamiento/cuestionario","es/fuerza-y-acondicionamiento/consulta","es/fuerza-y-acondicionamiento/informacion","strength-conditioning","strength-conditioning/questionnaire","strength-conditioning/consultation","strength-conditioning/information","es/entrenamiento-personalizado"];
const cssAllowed=new Set(['/static/night/css/night.css','/static/night/css/snc.css','/static/night/css/snc-funnel.css','/static/night/css/snc-funnel-es.css','/static/night/css/snc-funnel-v4.css','/static/night/css/snc-landing.css','/static/night/css/snc-questionnaire.css','/static/website.css','/static/exercise-prescription.css']);
export async function optimizeExerciseFunnel(dist){
 for(const route of routes){
  const file=join(dist,route,'index.html');
  let html=await readFile(file,'utf8');
  if(!html.includes('<meta name="robots" content="noindex, nofollow, noarchive">'))throw Error('Scope violation: '+route);
  const links=[...html.matchAll(/<link rel="stylesheet" href="(\/static\/[^"]+\.css)">/g)].filter(([,url])=>cssAllowed.has(url));
  if(!links.length)throw Error('No scoped styles: '+route);
  const css=[];
  for(const [tag,url] of links){
   css.push((await readFile(join(dist,url.slice(1)),'utf8')).replace(/\/\*[\s\S]*?\*\//g,'').replaceAll('url("../fonts/','url("/static/night/fonts/').replaceAll('url("./images/','url("/static/images/').replaceAll('font-display: swap','font-display: optional').split('\n').map(x=>x.trim()).filter(Boolean).join('\n'));
   if(tag!==links[0][0])html=html.replace(tag,'');
  }
  html=html.replace(links[0][0],()=>'<style data-ep-inline>\n'+css.join('\n')+'\n</style>');
  // First-paint enhancement for these exact hosts only; the unenhanced form
  // remains readable and correct without JavaScript.
  const inline=['snc-attribution.js','snc-funnel-cta.js'];
  if(/\/(?:questionnaire|cuestionario)$/.test(route))inline.push('snc-stepper.js');
  for(const name of inline){
   const src='/static/night/js/'+name, tag='<script defer src="'+src+'"></script>';
   if(!html.includes(tag))continue;
   const js=await readFile(join(dist,src.slice(1)),'utf8');
   html=html.replace(tag,'').replace('</body>',()=>'<script data-ep-local="'+name+'">\n'+js+'\n</script></body>');
  }
  // Remove the decorative full-viewport noise layer on small screens; it
  // does not convey content and can hold up rasterization on slower devices.
  html=html.replace('</head>','<style>@media(max-width:820px){body::after{content:none}.btn--ember{filter:none}.ep-proof,.fn-lede,.fn-microcopy{line-height:1.45}}@media(prefers-reduced-motion:reduce){.fq-form.is-stepper .snc-question:not([hidden]){animation:none}}</style></head>');
  await writeFile(file,html);
 }
}

