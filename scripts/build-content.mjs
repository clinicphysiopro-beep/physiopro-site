import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export async function buildContent(dist) {
  const base='https://physioprotijuana.com';
  const registry=JSON.parse(await readFile(new URL('../content/articles.json',import.meta.url),'utf8'));
  const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const route=(language,page)=>'/'+language+'/'+page.slug;
  const assets=new Map(), links=new Map(), entries=[];
  const clinic=JSON.parse(await readFile(new URL('../es/dolor-de-hombro.html',import.meta.url),'utf8').then(s=>s.split(/<script type="application\/ld\+json"[^>]*>/).slice(1).map(x=>x.split('</script>')[0]).find(x=>{try{return JSON.parse(x)['@type']==='MedicalClinic'}catch{return false}})));
  const {geo,priceRange,paymentAccepted,...verifiedClinic}=clinic;
  const schema={'@type':'MedicalClinic','@id':base+'/#clinic',name:verifiedClinic.name,url:base,telephone:'+52-663-487-5859',address:verifiedClinic.address,openingHoursSpecification:verifiedClinic.openingHoursSpecification,medicalSpecialty:'https://schema.org/Physiotherapy',contactPoint:{'@type':'ContactPoint',telephone:'+52-663-487-5859',contactType:'customer service',availableLanguage:['Spanish','English']}};
  for(const [i,pair] of registry.entries()) for(const lang of ['es','en']){
    const es=lang==='es', other=es?'en':'es', p=pair[lang], url=base+route(lang,p);
    const title=p.title+(es?' en Zona Río, Tijuana | PhysioPro':' in Zona Río, Tijuana | PhysioPro');
    if(title.length>=60||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)||p.stages.length!==4||p.faq.length!==2) throw Error('Invalid entry: '+p.slug);
    const map=[['es','es'],['en','en'],['es-MX','es'],['en-US','en']].map(([locale,l])=>[locale,base+route(l,pair[l])]);
    const alternates=map.map(([l,u])=>'<link rel="alternate" hreflang="'+l+'" href="'+u+'">').join('');
    const first=es?'Primera visita: valoración y tratamiento en la misma cita por $750 MXN.':'First visit: assessment and treatment in the same appointment for $750 MXN.';
    const faq=[p.faq,es?['¿Cuánto cuesta la primera visita?',first]:['What does the first visit cost?',first]];
    const breadcrumbs={'@type':'BreadcrumbList','@id':url+'#breadcrumbs',itemListElement:[
      {'@type':'ListItem',position:1,name:es?'Inicio':'Home',item:base+(es?'/es/':'/')},
      {'@type':'ListItem',position:2,name:p.heading,item:url}
    ]};
    const graph={'@context':'https://schema.org','@graph':[schema,{'@type':'FAQPage','@id':url+'#faq',mainEntity:faq.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))},breadcrumbs]};
    const wa='https://wa.me/526634875859?text='+encodeURIComponent(es?'Hola, me gustaría agendar la primera sesión de PhysioPro (valoración y tratamiento por $750 MXN).':'Hello, I’d like to book the first PhysioPro visit (assessment and treatment for $750 MXN).');
    const bySlug=new Map(registry.map(row=>[row[lang].slug,row[lang]]));
    if(p.related!==undefined&&(!Array.isArray(p.related)||p.related.length!==2||new Set(p.related).size!==2||p.related.some(slug=>slug===p.slug||!bySlug.has(slug)))) throw Error('Invalid related links: '+p.slug);
    const related=p.related?p.related.map(slug=>bySlug.get(slug)):[registry[(i+1)%registry.length][lang],registry[(i+2)%registry.length][lang]];
    const address='José María Velasco 2632, Zona Urbana Río Tijuana, 22010 Tijuana, B.C., '+(es?'México':'Mexico');
    const hours=es?'Lun–Vie 7:00 a. m.–7:00 p. m. · Sáb 7:00 a. m.–3:00 p. m. · Dom cerrado':'Mon–Fri 7:00 AM–7:00 PM · Sat 7:00 AM–3:00 PM · Sun closed';
    const contact=es?'/es/contacto':'/contact';
    const a=(u,t)=>'<a href="'+escape(u)+'">'+escape(t)+'</a>';
    const headings=es?['Valoración','Ajuste inicial','Carga progresiva','Regreso a tu actividad']:['Assessment','Initial adjustments','Progressive loading','Return to activity'];
    const description=p.heading+' · Zona Río, Tijuana. '+first;
    const metaDescMap={'rehabilitacion-hombro-tijuana':'Fisioterapia y rehabilitación de hombro en Zona Río, Tijuana. Evaluación y tratamiento desde la primera sesión por $750 MXN. Atención 1:1 por cita.'};
    const metaDescription=metaDescMap[p.slug]||description;
    const page='<!doctype html><html lang="'+(es?'es-MX':'en')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title><meta name="description" content="'+escape(metaDescription)+'"><link rel="canonical" href="'+url+'">'+alternates+'<meta property="og:title" content="'+escape(title)+'"><meta property="og:description" content="'+escape(description)+'"><meta property="og:image" content="'+base+'/static/images/v3/gym.jpg"><meta property="og:url" content="'+url+'"><link rel="stylesheet" href="/static/website.css"><script type="application/ld+json">'+JSON.stringify(graph).replace(/</g,'\\u003c')+'</script><style>body.pp-phase{margin:0;background:#111;color:#fafafa;font-family:Manrope,system-ui,sans-serif;overflow-wrap:anywhere}.pp-phase a{color:#ffd390;text-decoration:underline}.pp-phase a:focus-visible{outline:2px solid #fff;outline-offset:4px}.pp-shell{width:min(100% - 2rem,65rem);margin-inline:auto}.pp-top,.pp-foot,.pp-section{padding-block:1.5rem}.pp-top{display:flex;justify-content:space-between;flex-wrap:wrap;gap:1rem}.pp-intro{padding:clamp(2rem,7vw,5rem) 0;background:#1b1b1b}.pp-intro h1{font:800 clamp(2rem,6vw,4rem)/1.13 Montserrat,system-ui,sans-serif;max-width:24ch;color:inherit}.pp-intro p,.pp-section p{max-width:68ch;color:inherit}.pp-btn{display:inline-flex;align-items:center;min-height:48px;padding:.6rem 1rem;background:#ffab47;color:#141414!important;border-radius:.5rem;font-weight:750}.pp-steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem;list-style-position:inside;padding:0}.pp-steps li{padding:1rem;background:#202020}.pp-steps h3{display:inline;color:inherit}.pp-phase h2,.pp-phase summary{color:inherit}.pp-foot{border-top:1px solid #555}</style><script async src="https://www.googletagmanager.com/gtag/js?id=G-PXDTD1M7WK"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag(\'js\',new Date());gtag(\'config\',\'G-PXDTD1M7WK\');if(!window.__ppWaTrack){window.__ppWaTrack=true;document.addEventListener(\'click\',function(e){var a=e.target&&e.target.closest&&e.target.closest(\'a[href*="wa.me"]\');if(a){gtag(\'event\',\'whatsapp_click\',{page_path:location.pathname,cta_key:\'whatsapp_cta\'});}});}</script></head><body class="pp-phase"><header class="pp-shell pp-top">'+a(es?'/es/':'/','PhysioPro')+a(route(other,pair[other]),es?'English':'Español')+'</header><main><section class="pp-intro"><div class="pp-shell"><p>PhysioPro Rehab &amp; Performance · Zona Río, Tijuana</p><h1>'+escape(p.heading)+'</h1><p>'+(es?'Atención 1:1 con Leonardo Machado, LFT.':'One-on-one care with Leonardo Machado, LFT.')+' '+escape(first)+'</p><a class="pp-btn" href="'+wa+'">'+(es?'Agenda por WhatsApp':'Book via WhatsApp')+'</a></div></section><section class="pp-shell pp-section"><h2>'+(es?'Cómo avanzamos':'How we progress')+'</h2><ol class="pp-steps">'+p.stages.map((s,i)=>'<li><h3>'+headings[i]+'</h3><p>'+escape(s)+'</p></li>').join('')+'</ol></section><section class="pp-shell pp-section"><h2>'+(es?'Preguntas frecuentes':'Frequently asked questions')+'</h2>'+faq.map(([q,a])=>'<details><summary>'+escape(q)+'</summary><p>'+escape(a)+'</p></details>').join('')+'</section><section class="pp-shell pp-section"><h2>'+(es?'Más información':'Explore more')+'</h2><ul>'+[a(p.anchor,es?'Guía relacionada':'Related guide'),...related.map(r=>a(route(lang,r),r.heading))].map(l=>'<li>'+l+'</li>').join('')+'</ul></section></main><footer class="pp-shell pp-foot">'+a(contact,es?'Contacto y horarios':'Contact and hours')+' · '+a('tel:+526634875859','+52 663 487 5859')+'<p>'+escape(address)+'</p><p>'+escape(hours)+'</p></footer></body></html>\n';
    assets.set(route(lang,p),page);
    entries.push({url,alternates:map,title});
    links.set(p.anchor,[...(links.get(p.anchor)||[]),[route(lang,p),p.heading,es]]);
  }
  if(assets.size!==14) throw Error('Expected 14 distinct routes');
  await Promise.all([...assets].map(async ([r,html])=>{
    const f=path.join(dist,r.slice(1)+'.html');
    try{await access(f);throw Error('Refusing to overwrite '+r)}catch(e){if(e.code!=='ENOENT')throw e}
    await mkdir(path.dirname(f),{recursive:true});await writeFile(f,html);
  }));
  for(const [r,targets] of links){
    const f=path.join(dist,r.slice(1)+'.html');
    const src=await readFile(f,'utf8'), es=targets[0][2];
    if(!src.includes('</main>'))throw Error('Missing hub landmark: '+r);
    await writeFile(f,src.replace('</main>','<section class="page-section"><h2>'+(es?'Guías de fisioterapia en Tijuana':'Physical therapy guides in Tijuana')+'</h2><ul>'+targets.map(([u,t])=>'<li><a href="'+u+'">'+escape(t)+'</a></li>').join('')+'</ul></section></main>'));
  }
  const sitemap=path.join(dist,'sitemap.xml'), llms=path.join(dist,'llms.txt');
  const xml=await readFile(sitemap,'utf8');
  if(entries.some(e=>xml.includes('<loc>'+e.url+'</loc>')))throw Error('Sitemap collision');
  await writeFile(sitemap,xml.replace('</urlset>',entries.map(e=>'  <url>\n    <loc>'+e.url+'</loc>\n'+e.alternates.map(([l,u])=>'    <xhtml:link rel="alternate" hreflang="'+l+'" href="'+u+'"/>\n').join('')+'  </url>\n').join('')+'</urlset>'));
  await writeFile(llms,(await readFile(llms,'utf8')).trimEnd()+'\n\n## Bilingual rehabilitation guides\n\n'+entries.map(e=>'- ['+e.title+']('+e.url+')').join('\n')+'\n');
  return [...assets.keys()];
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]!=='--dry-run')throw Error('Run npm run build or pass --dry-run to preview registry routes.');
  const data=JSON.parse(await readFile(new URL('../content/articles.json',import.meta.url),'utf8'));
  console.log(data.flatMap(p=>['/es/'+p.es.slug,'/en/'+p.en.slug]).join('\n'));
}
