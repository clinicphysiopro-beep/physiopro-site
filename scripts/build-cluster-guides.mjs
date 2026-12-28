import path from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const web='https://physioprotijuana.com';
const e=(s)=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const j=(s)=>JSON.stringify(s).replaceAll('<','\\u003c');
const h=(u,t)=>'<a href="'+e(u)+'">'+e(t)+'</a>';
const langs=['es','en'];
const r=(l,slug)=>'/'+l+'/'+slug;
const clinic=web+'/#clinic';
const live=(dist,p)=> p.endsWith('/') ? path.join(dist,p.slice(1),'index.html') : path.join(dist,p.slice(1)+'.html');
export async function buildClusters(dist){
 const content=JSON.parse(await readFile(new URL('../content/pure-seo-guides.json',import.meta.url)));
 const phase4=JSON.parse(await readFile(new URL('../content/articles.json',import.meta.url)));
 if(content.length!==4||phase4.length!==7)throw Error('Unexpected cluster or Phase 4 count');
 const hub={es:['/es/','/es/que-tratamos','/es/lesiones-deportivas','/es/precio-fisioterapia-tijuana'],en:['/','/what-we-treat','/sports-injuries','/tijuana-san-diego-physical-therapy']};
 const subjects=[phase4.map((_,i)=>i),[6],[0,2,3,4],[1,4]];
 const phase=(l,n)=>[r(l,phase4[n][l].slug),phase4[n][l].heading];
 const requests=new Map(),entries=[];
 const backlink=(p,to,title,l)=>{
  const prev=requests.get(p)??{l,links:new Map()};
  if(prev.l!==l)throw Error('Hub language mismatch '+p);prev.links.set(to,title);requests.set(p,prev);
 };
 for(let k=0;k<content.length;k++)for(const l of langs){
  const es=l==='es';
  const [slug,title,description,head1,body1,head2,body2,q1,a1,q2,a2]=content[k][l];
  const route=r(l,slug),url=web+route,home=hub[l][0],hubRoute=hub[l][1];
  const match=langs.map(x=>[x==='es'?'es-MX':'en-US',web+r(x,content[k][x][0])]);
  const alt=[...match,...match.map(([code,href])=>[code.slice(0,2),href]),['x-default',match[1][1]]];
  const offer=es?'Primera cita 1:1 con Leonardo Machado, LFT: valoración y tratamiento por $750 MXN en Zona Río, Tijuana.':'First visit: one-on-one assessment and treatment with Leonardo Machado, LFT, for $750 MXN in Zona Río, Tijuana.';
  const msg=es?'Hola, me gustaría agendar la primera sesión de PhysioPro (valoración y tratamiento por $750 MXN).':'Hello, I’d like to book the first PhysioPro visit (assessment and treatment for $750 MXN).';
  const book='https://wa.me/526634875859?text='+encodeURIComponent(msg);
  const metaDescMap={'fisioterapia-deportiva-jiu-jitsu-crossfit-tijuana':'Fisioterapia deportiva en Zona Río, Tijuana para jiu-jitsu y CrossFit. Evaluamos carga, síntomas y regreso progresivo al entrenamiento. Primera sesión $750 MXN.','sports-physical-therapy-jiu-jitsu-crossfit-tijuana':'Sports physical therapy in Zona Río, Tijuana for jiu-jitsu and CrossFit. Load management, injury assessment, and return-to-training plans. $750 MXN.'};
  const metaDescription=metaDescMap[slug]||description;
  const qas=[[q1,a1],[q2,a2]];
  const refs=k===3?[['https://www.nice.org.uk/guidance/ng59/chapter/Recommendations',es?'Guía clínica NICE sobre dolor lumbar y ciática':'NICE guideline on low back pain and sciatica'],['https://www.nhs.uk/conditions/sciatica/',es?'NHS: señales de urgencia en la ciática':'NHS: urgent warning signs with sciatica']]:[];
  const graph={'@context':'https://schema.org','@graph':[
   {'@type':'MedicalClinic','@id':clinic},
   {'@type':'Article','@id':url+'#article',headline:title,description,inLanguage:es?'es-MX':'en-US',mainEntityOfPage:{'@type':'WebPage','@id':url},image:[web+'/static/images/v3/gym.jpg'],author:{'@type':'Organization','@id':clinic},publisher:{'@id':clinic}},
   {'@type':'FAQPage','@id':url+'#faq',mainEntity:qas.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))},
   {'@type':'BreadcrumbList',itemListElement:[[home,es?'Inicio':'Home'],[hubRoute,es?'Qué tratamos':'What we treat'],[route,title]].map(([p,name],i)=>({'@type':'ListItem',position:i+1,name,item:web+p}))}
  ]};
  const associated=[[hubRoute,es?'Qué tratamos':'What we treat'],...[...new Set(subjects[k])].map(n=>phase(l,n)),...content.flatMap((p,i)=>i===k?[]:[[r(l,p[l][0]),p[l][1]]])];
  for(const p of new Set([home,hubRoute,hub[l][k===2?2:3],...subjects[k].map(n=>phase(l,n)[0])]))backlink(p,route,title,l);
  const stylesheet=':root{font-family:system-ui,sans-serif;color:#171717;background:#fff;line-height:1.55}body{margin:0}main,header,footer{width:min(720px,calc(100% - 2.5rem));margin:auto}header{display:flex;flex-wrap:wrap;gap:1rem;align-items:center;justify-content:space-between;padding:1rem 0;border-bottom:1px solid #ddd}section{padding:1rem 0}h1{line-height:1.12;font-size:clamp(2rem,5.2vw,3rem);margin:.5rem 0}h2{line-height:1.24}a{color:#174934;text-underline-offset:.17em}a:focus-visible{outline:3px solid #1a6e56;outline-offset:3px}.cta{display:inline-flex;align-items:center;background:#174934;color:white;min-height:46px;padding:.1rem 1rem;border-radius:.6rem;text-decoration:none;font-weight:700}.fine{color:#464646}li{margin:.5rem 0}footer{padding:1rem 0;border-top:1px solid #ddd}';
  const page='<!doctype html><html lang="'+(es?'es-MX':'en-US')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(title+' | PhysioPro')+'</title><meta name="description" content="'+e(metaDescription)+'"><link rel="canonical" href="'+e(url)+'">'+alt.map(([code,href])=>'<link rel="alternate" hreflang="'+code+'" href="'+e(href)+'">').join('')+'<meta property="og:type" content="article"><meta property="og:title" content="'+e(title+' | PhysioPro')+'"><meta property="og:description" content="'+e(description)+'"><meta property="og:url" content="'+e(url)+'"><meta property="og:image" content="'+web+'/static/images/v3/gym.jpg"><script type="application/ld+json">'+j(graph)+'</script><style>'+stylesheet+'</style><script async src="https://www.googletagmanager.com/gtag/js?id=G-PXDTD1M7WK"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag(\'js\',new Date());gtag(\'config\',\'G-PXDTD1M7WK\');if(!window.__ppWaTrack){window.__ppWaTrack=true;document.addEventListener(\'click\',function(e){var a=e.target&&e.target.closest&&e.target.closest(\'a[href*="wa.me"]\');if(a){gtag(\'event\',\'whatsapp_click\',{page_path:location.pathname,cta_key:\'whatsapp_cta\'});}});}</script></head><body><header>'+h(home,'PhysioPro Rehab & Performance')+h(match[es?1:0][1],es?'English':'Español')+'</header><main><section><p class="fine">PhysioPro Rehab &amp; Performance · Zona Río, Tijuana</p><h1>'+e(title)+'</h1><p>'+e(offer)+'</p><a class="cta" href="'+e(book)+'">'+(es?'Agenda por WhatsApp':'Book via WhatsApp')+'</a></section><section><h2>'+e(head1)+'</h2><p>'+e(body1)+'</p><h2>'+e(head2)+'</h2><p>'+e(body2)+'</p></section><section><h2>'+(es?'Preguntas frecuentes':'Frequently asked questions')+'</h2>'+qas.map(([q,a])=>'<h3>'+e(q)+'</h3><p>'+e(a)+'</p>').join('')+(refs.length?'<p>'+refs.map(([u,t])=>h(u,t)).join(' · ')+'</p>':'')+'</section><section><h2>'+(es?'Guías relacionadas':'Related guides')+'</h2><ul>'+associated.map(([u,t])=>'<li>'+h(u,t)+'</li>').join('')+'</ul></section></main><footer>'+h(es?'/es/contacto':'/contact',es?'Contacto y horarios':'Contact and hours')+' · '+h('tel:+526634875859','+52 663 487 5859')+'<p>José María Velasco 2632, Zona Urbana Río Tijuana, 22010 Tijuana, B.C., México.</p></footer></body></html>';
  await mkdir(path.dirname(live(dist,route)),{recursive:true});
  await writeFile(live(dist,route),page,{flag:'wx'});
  entries.push({url,alt});
 }
 for(const [p,info] of requests){
  const f=live(dist,p), raw=await readFile(f,'utf8');
  if(!raw.includes('</main>'))throw Error('Missing main element '+p);
  const list='<section class="page-section"><h2>'+(info.l==='es'?'Más guías de PhysioPro':'More PhysioPro guides')+'</h2><ul>'+[...info.links].map(([u,t])=>'<li>'+h(u,t)+'</li>').join('')+'</ul></section>';
  await writeFile(f,raw.replace('</main>',list+'</main>'));
 }
 const sitemap=path.join(dist,'sitemap.xml'),xml=await readFile(sitemap,'utf8');
 if(entries.length!==8||entries.some(a=>xml.includes('<loc>'+a.url+'</loc>')))throw Error('Cluster count or sitemap collision');
 await writeFile(sitemap,xml.replace('</urlset>',entries.map(({url,alt})=>'  <url>\n    <loc>'+e(url)+'</loc>\n'+alt.map(([code,u])=>'    <xhtml:link rel="alternate" hreflang="'+code+'" href="'+e(u)+'"/>\n').join('')+'  </url>\n').join('')+'</urlset>'));
}
