import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const origin='https://physioprotijuana.com';
const protectedPath=/^\/(?:es\/(?:fuerza-y-acondicionamiento|entrenamiento-personalizado)|strength-conditioning|static\/night)(?:\/|$)/;
const hubs={en:'/site-directory',es:'/es/directorio-del-sitio'};
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dec=x=>x.replace(/&amp;|&#38;/gi,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ');
const attrs=s=>Object.fromEntries([...s.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),dec(m[2]??m[3]??m[4])]));
const anchors=s=>[...s.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').matchAll(/<a\b[^>]*>/gi)].map(m=>attrs(m[0]).href).filter(Boolean);
const lang=p=>p==='/es'||p.startsWith('/es/')?'es':'en';
const geo=[
['/es/fisioterapia-pacientes-chula-vista-tijuana','/en/physical-therapy-chula-vista-tijuana'],
['/es/fisioterapia-garita-san-ysidro-tijuana','/en/physical-therapy-san-ysidro-border'],
['/es/fisioterapia-otay-mesa-tijuana','/en/physical-therapy-otay-ranch-otay-mesa'],
['/es/fisioterapia-playas-de-tijuana','/en/physical-therapy-playas-de-tijuana'],
['/es/fisioterapia-hipodromo-chapultepec-tijuana','/en/physical-therapy-hipodromo-chapultepec-tijuana'],
['/es/fisioterapia-rosarito-tijuana','/en/physical-therapy-rosarito-tijuana']];
const seeds={en:['/contact','/first-session','/tijuana-san-diego-physical-therapy','/en/physical-therapy-near-san-diego-border','/en/zona-rio-tijuana-physical-therapy-guide','/en/cash-pay-physical-therapy-tijuana-san-diego'],es:['/es/contacto','/es/primera-sesion','/es/precio-fisioterapia-tijuana','/es/fisioterapia-cerca-garita-san-ysidro','/es/fisioterapia-zona-rio-tijuana-guia','/es/fisioterapia-sin-seguro-tijuana-san-diego']};
const pagesFile=(d,p)=>path.join(d,p.slice(1)+(p.endsWith('/')?'index.html':'.html'));
const urlpath=(v,b='/')=>{try{const u=new URL(v,origin+b);return u.origin===origin?u.pathname:null;}catch{return null;}};
async function content(d){
 const xml=await readFile(path.join(d,'sitemap.xml'),'utf8');
 const canon=[...xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(m=>urlpath(m[1].trim()));
 if(canon.some(x=>!x)||new Set(canon).size!==canon.length)throw Error('Invalid canonical sitemap routes');
 return new Map(await Promise.all(canon.map(async p=>[p,await readFile(pagesFile(d,p),'utf8')])));
}
const title=(s,p)=>dec((s.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]??s.match(/<title>([^<]+)<\/title>/i)?.[1]??p).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim());
const group=p=>geo.flat().includes(p)||/border|san-diego|garita|zona-rio/.test(p)?0:/knee|rodilla|ankle|tobillo|sport|deport|injur|hombro|shoulder|sciatica|ciatica|rehab|dolor|pain|back|espalda|strength|fuerza|movilidad|mobility|regreso|return|hip|cadera|clinica/.test(p)?1:2;
const counterpart=(s,p,pages)=>{
 for(const m of s.matchAll(/<link\b[^>]*>/gi)){
  const a=attrs(m[0]);if(a.rel!=='alternate'||!(lang(p)==='es'?/^en(?:-|$)/i:/^es(?:-|$)/i).test(a.hreflang??''))continue;
  const q=urlpath(a.href,p);
  if(q&&q!==p&&pages.has(q)&&[...pages.get(q).matchAll(/<link\b[^>]*>/gi)].some(m=>{const a=attrs(m[0]);return a.rel==='alternate'&&lang(p)===String(a.hreflang).split('-')[0]&&urlpath(a.href,q)===p;}))return q;
 }
};
export async function wireSiteNavigation(d){
 const pages=await content(d);
 const sections=new Map();
 const add=(from,to,section)=>{
  if(!pages.has(from)||!pages.has(to)||from===to||protectedPath.test(from))return;
  if(anchors(pages.get(from)).some(a=>urlpath(a,from)===to))return;
  if(!sections.has(from))sections.set(from,new Map());
  const bySection=sections.get(from);
  if(!bySection.has(section))bySection.set(section,new Set());
  bySection.get(section).add(to);
 };
 for(const [p,s] of pages){
  const partner=counterpart(s,p,pages); if(partner)add(p,partner,'translation');
 }
 // Travel guides link from the booking/logistics pages patients actually use,
 // not arbitrary clinical articles or duplicated footer blocks.
 for(const [es,en] of geo) for(const [l,target] of [['es',es],['en',en]])if(pages.has(target))for(const from of seeds[l])add(from,target,'travel');
 const conditions=JSON.parse(await readFile(new URL('../content/articles.json',import.meta.url),'utf8'));
 for(const l of ['es','en']){
  const p=conditions.map(x=>'/'+l+'/'+x[l].slug);
  for(const [i,to] of p.entries()){
   const related=[[2,3,4,5],[2,4],[0,1,3,4],[0,2,5],[0,1,2,5],[0,3,4],[0,1,2,3,4,5]][i]??[];
   const shared=l==='es'?['/es/que-tratamos','/es/lesiones-deportivas','/es/precio-fisioterapia-tijuana','/es/primera-sesion','/es/']:['/what-we-treat','/sports-injuries','/tijuana-san-diego-physical-therapy','/first-session','/'];
   const froms=[...related.map(n=>p[n]),...shared];
   // Count unique main-content links already present before adding only the
   // number needed from the ordered, topic-relevant sources.
   const seen=new Set([...pages].filter(([r,s])=>r!==to&&lang(r)===l&&anchors((s.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)??[])[0]??'').some(a=>urlpath(a,r)===to)).map(([r])=>r));
   for(const from of froms){if(seen.size>=5)break;if(seen.has(from))continue;add(from,to,'clinical');if(sections.get(from)?.get('clinical')?.has(to))seen.add(from);}
  }
 }
 for(const [p,s] of pages){
  if(protectedPath.test(p))continue;
  const l=lang(p), data=sections.get(p)??new Map();
  const section=(heading,items)=>'<section class="page-section"><h2>'+heading+'</h2><ul>'+[...items].map(q=>'<li><a href="'+esc(q)+'">'+esc(title(pages.get(q),q))+'</a></li>').join('')+'</ul></section>';
  let html='';
  if(data.has('clinical'))html+=section(l==='es'?'Guías relacionadas de rehabilitación':'Related rehabilitation guides',data.get('clinical'));
  if(data.has('travel'))html+=section(l==='es'?'Cómo planear tu visita desde distintas zonas':'Planning your trip to the Tijuana clinic',data.get('travel'));
  if(data.has('translation'))html+=[...data.get('translation')].map(q=>'<p><a hreflang="'+lang(q)+'" href="'+esc(q)+'">'+(l==='es'?'Read this page in English':'Leer esta página en español')+'</a></p>').join('');
  if(p==='/'||p==='/es/')html+='<section class="page-section"><h2>'+(l==='es'?'Directorio de guías y servicios':'Browse clinic guides and services')+'</h2><p><a href="'+hubs[l]+'">'+(l==='es'?'Ver el directorio en español':'Browse the English directory')+'</a> · <a href="'+hubs[l==='es'?'en':'es']+'">'+(l==='es'?'English directory':'Directorio en español')+'</a></p></section>';
  if(html){
   if(!/<\/main>/i.test(s))throw Error('No main landmark '+p);
   await writeFile(pagesFile(d,p),s.replace(/<\/main>/i,()=>html+'</main>'));
  }
 }
 for(const l of ['es','en']){
  const es=l==='es',other=es?'en':'es';
  const groups=es?['Ubicación y viaje','Rehabilitación y movimiento','Clínica y recursos']:['Location and travel','Rehabilitation and movement','Clinic and resources'];
  const names=es?'Directorio de guías y servicios':'Clinic and rehabilitation directory';
  const html='<!doctype html><html lang="'+l+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="'+esc(es?'Encuentra información de la clínica y guías de rehabilitación en PhysioPro Tijuana.':'Find the clinic information and rehabilitation guides published by PhysioPro Tijuana.')+'"><title>'+names+' | PhysioPro</title><link rel="canonical" href="'+origin+hubs[l]+'"><link rel="alternate" hreflang="es-MX" href="'+origin+hubs.es+'"><link rel="alternate" hreflang="en-US" href="'+origin+hubs.en+'"><style>body{max-width:72ch;margin:2rem auto;padding:0 1rem;font:1rem/1.6 system-ui,sans-serif}li{margin:.5rem 0}a{color:#174934}a:focus-visible{outline:2px solid}</style><script async src="https://www.googletagmanager.com/gtag/js?id=G-PXDTD1M7WK"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag(\'js\',new Date());gtag(\'config\',\'G-PXDTD1M7WK\');if(!window.__ppWaTrack){window.__ppWaTrack=true;document.addEventListener(\'click\',function(e){var a=e.target&&e.target.closest&&e.target.closest(\'a[href*="wa.me"]\');if(a){gtag(\'event\',\'whatsapp_click\',{page_path:location.pathname,cta_key:\'whatsapp_cta\'});}});}</script></head><body><header><a href="'+(es?'/es/':'/')+'">PhysioPro</a> · <a href="'+hubs[other]+'">'+(es?'English':'Español')+'</a></header><main><h1>'+names+'</h1>'+groups.map((s,i)=>'<section><h2>'+s+'</h2><ul>'+[...pages].filter(([p])=>lang(p)===l&&group(p)===i).sort(([a],[b])=>a.localeCompare(b)).map(([p,v])=>'<li><a href="'+esc(p)+'">'+esc(title(v,p))+'</a></li>').join('')+'</ul></section>').join('')+'</main></body></html>';
  await writeFile(pagesFile(d,hubs[l]),html,{flag:'wx'});
 }
}
export async function auditSiteNavigation(d){
 const pages=await content(d);
 const inScope=[...pages.keys()];
 for(const p of Object.values(hubs))pages.set(p,await readFile(pagesFile(d,p),'utf8'));
 const redirectFile=await readFile(path.join(d,'_redirects'),'utf8');
 const redirects=new Map(redirectFile.split(/\r?\n/).map(x=>x.trim().split(/\s+/)).filter(([p,q,c])=>p&&q&&/^30[1278]$/.test(c)&&p.startsWith('/')&&q.startsWith('/')&&!/[*:]/.test(p)));
 const direct=(p)=>{const reset=p.replace(/\.html$/,'').replace(/\/$/,'');return [p,reset,reset+'/'].find(x=>pages.has(x));};
 const resolve=(p)=>{const hops=[],seen=new Set();while(redirects.has(p)){if(seen.has(p))return {cycle:true,hops};seen.add(p);p=redirects.get(p);hops.push(p);}return {p:direct(p)??p,hops};};
 const forward=new Map(), inbound=new Map(), mainInbound=new Map(), offSitemap=new Map(), redirected=[], chains=[];
 for(const [p,html] of pages){
  const internal=anchors(html).map(x=>urlpath(x,p)).filter(x=>x&&x!==p);
  const main=anchors((html.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)??[])[0]??'').map(x=>urlpath(x,p)).filter(x=>x&&x!==p);
  const links=new Set();
  for(const q of new Set(internal)){
   const out=resolve(q);
   if(out.cycle||out.hops.length>1)chains.push([p,q,out]);
   if(out.hops.length)redirected.push([p,q,out.p]);
   if(pages.has(out.p)&&out.p!==p){links.add(out.p);if(!inbound.has(out.p))inbound.set(out.p,new Set());inbound.get(out.p).add(p);}
   else if(out.p!==p){if(!offSitemap.has(out.p))offSitemap.set(out.p,new Set());offSitemap.get(out.p).add(p);}
  }
  forward.set(p,links);
  for(const q of new Set(main)){
   const r=resolve(q).p;
   if(!pages.has(r)||r===p)continue;
   if(!mainInbound.has(r))mainInbound.set(r,new Set());mainInbound.get(r).add(p);
  }
 }
 const rootDepth={};
 for(const root of ['/','/es/','/en/']){
  const rootPath=resolve(root).p;
  const seen=new Map([[rootPath,0]]),queue=[rootPath];
  for(let i=0;i<queue.length;i++){const p=queue[i];for(const next of forward.get(p)??[]){if(seen.has(next))continue;seen.set(next,seen.get(p)+1);queue.push(next);}}
  rootDepth[root]=Object.fromEntries(inScope.map(p=>[p,seen.get(p)??null]));
 }
 const unresolved=[];
 for(const [p,sources] of offSitemap){
  // Off-sitemap links include permitted legal URLs, static assets and runtime
  // routes. Check both static file conventions without making network calls.
  const supported=[p,p.endsWith('/')?p+'index.html':p+'.html',p+'/index.html'];
  if(!p.startsWith('/api/')&&!p.startsWith('/cdn-cgi/')&&!(await Promise.all(supported.map(q=>readFile(path.join(d,q.slice(1))).then(()=>true,()=>false)))).some(Boolean))unresolved.push({path:p,examples:[...sources].slice(0,5),sources:sources.size});
 }
 return {sitemapCount:inScope.length,roots:Object.fromEntries(Object.entries(rootDepth).map(([r,m])=>[r,{max:Math.max(...Object.values(m).filter(x=>x!==null)),unreached:Object.keys(m).filter(x=>m[x]===null),overTwo:Object.keys(m).filter(x=>m[x]>2)}])),routes:inScope.map(p=>({path:p,inbound:inbound.get(p)?.size??0,contextualInbound:[...(mainInbound.get(p)??[])].filter(q=>!Object.values(hubs).includes(q)),outbound:forward.get(p)?.size??0,localeAlternative:counterpart(pages.get(p),p,pages)??null,depth:Object.fromEntries(Object.entries(rootDepth).map(([r,m])=>[r,m[p]]))})),unresolved,redirected,chains};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const d=path.resolve(process.argv[2]??'dist');
 if(process.argv.includes('--wire'))await wireSiteNavigation(d);
 const report=await auditSiteNavigation(d);
 console.log(JSON.stringify(report,null,2));
}
