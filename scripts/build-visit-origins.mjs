import path from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const site='https://physioprotijuana.com';
const langs=['es','en'];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(u,t)=>'<a href="'+esc(u)+'">'+esc(t)+'</a>';
const route=(lang,p)=>'/'+lang+'/'+p[lang][0];
const refs={transit:[['https://www.sdmts.com/transit-services/trolley','MTS Trolley']],cbp:[['https://bwt.cbp.gov/','CBP Border Wait Times'],['https://www.help.cbp.gov/s/article/Article-1363?language=en_US','CBP Ready Lane'],['https://www.help.cbp.gov/s/article/Article-1068?language=en_US','CBP SENTRI']],waits:[['https://bwt.cbp.gov/','CBP Border Wait Times']]};
export async function buildVisitOrigins(dist){
  const read=async f=>JSON.parse(await readFile(new URL('../content/'+f,import.meta.url),'utf8'));
  const [registry,conditions]=await Promise.all([read('visit-origins.json'),read('articles.json')]);
  if(registry.length!==6)throw Error('Expected six bilingual origins');
  const sitemap=path.join(dist,'sitemap.xml'), existing=await readFile(sitemap,'utf8');
  const entries=[],seen=new Set();
  for(const item of registry)for(const lang of langs){
    const es=lang==='es', other=es?'en':'es';
    const [slug,title,first,second,q,a]=item[lang];
    const p=route(lang,item), url=site+p, home=es?'/es/':'/', contact=es?'/es/contacto':'/contact';
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||seen.has(p)||existing.includes('<loc>'+url+'</loc>'))throw Error('Duplicate or invalid visit route: '+p);
    seen.add(p);
    const alternatives=[['es-MX','es'],['es','es'],['en-US','en'],['en','en'],['x-default','en']].map(([tag,l])=>[tag,site+route(l,item)]);
    const alt=alternatives.map(([tag,href])=>'<link rel="alternate" hreflang="'+tag+'" href="'+href+'">').join('');
    const address='José María Velasco 2632, Zona Urbana Río Tijuana, 22010 Tijuana, B.C., '+(es?'México':'Mexico');
    const place=es?'Todas las citas se realizan en nuestra única clínica, en Zona Río, Tijuana.':'All appointments take place at our single clinic in Zona Río, Tijuana.';
    const related=item.conditions.map(i=>conditions[i][lang]).map(c=>link('/'+lang+'/'+c.slug,c.heading));
    const sources=(refs[item.source]??[]).map(([u,t])=>link(u,t));
    const crumbs=[[site+home,es?'Inicio':'Home'],[site+contact,es?'Contacto':'Contact'],[url,title]];
    const graph={'@context':'https://schema.org','@graph':[{'@type':'WebPage','@id':url+'#webpage',url,name:title,inLanguage:es?'es-MX':'en-US',about:{'@id':site+'/#clinic'}},{'@type':'BreadcrumbList',itemListElement:crumbs.map(([item,name],i)=>({'@type':'ListItem',position:i+1,name,item}))},{'@type':'FAQPage',mainEntity:[{'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}]}]};
    const html='<!doctype html><html lang="'+(es?'es-MX':'en-US')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title+' | PhysioPro')+'</title><meta name="description" content="'+esc(first)+'"><meta property="og:type" content="website"><meta property="og:site_name" content="PhysioPro"><meta property="og:title" content="'+esc(title+' | PhysioPro')+'"><meta property="og:description" content="'+esc(first)+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+site+'/static/images/v3/gym.jpg"><link rel="canonical" href="'+url+'">'+alt+'<script type="application/ld+json">'+JSON.stringify(graph).replace(/</g,'\\u003c')+'</script><style>body{margin:0;background:#111;color:#fafafa;font:1rem/1.65 system-ui;overflow-wrap:anywhere}a{color:#ffd390}a:focus-visible{outline:2px solid #fff;outline-offset:4px}.shell{width:min(100% - 2rem,52rem);margin-inline:auto;padding-block:1.25rem}h1{font-size:clamp(2rem,7vw,3.4rem);line-height:1.12}h2{line-height:1.25}.book{display:inline-block;padding:.6rem .85rem;background:#ffd390;color:#101010;border-radius:.4rem;font-weight:700}footer{border-top:1px solid #666}</style><script async src="https://www.googletagmanager.com/gtag/js?id=G-PXDTD1M7WK"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag(\'js\',new Date());gtag(\'config\',\'G-PXDTD1M7WK\');if(!window.__ppWaTrack){window.__ppWaTrack=true;document.addEventListener(\'click\',function(e){var a=e.target&&e.target.closest&&e.target.closest(\'a[href*="wa.me"]\');if(a){gtag(\'event\',\'whatsapp_click\',{page_path:location.pathname,cta_key:\'whatsapp_cta\'});}});}</script></head><body><header class="shell"><nav aria-label="'+(es?'Ubicación de la página':'Breadcrumb')+'">'+link(home,es?'Inicio':'Home')+' › '+link(contact,es?'Contacto':'Contact')+' · '+link(route(other,item),es?'English':'Español')+'</nav></header><main class="shell"><h1>'+esc(title)+'</h1><p>'+esc(place)+'</p><section><h2>'+(es?'Cómo organizar tu traslado':'Planning your trip')+'</h2><p>'+esc(first)+'</p><p>'+esc(second)+'</p>'+(sources.length?'<ul><li>'+sources.join('</li><li>')+'</li></ul>':'')+'</section><section><h2>'+esc(q)+'</h2><p>'+esc(a)+'</p></section><section><h2>'+(es?'Prepara tu visita':'Prepare for your visit')+'</h2><p>'+esc(address)+'</p><p><a class="book" href="https://wa.me/526634875859">'+(es?'Consulta por WhatsApp':'Ask on WhatsApp')+'</a></p><p>'+link(contact,es?'Consulta el horario y contacto':'See clinic hours and contact details')+'</p></section><section><h2>'+(es?'Guías relacionadas':'Related guides')+'</h2><ul><li>'+related.join('</li><li>')+'</li></ul></section></main><footer class="shell">PhysioPro Rehab &amp; Performance · '+link('tel:+526634875859','+52 663 487 5859')+'</footer></body></html>\n';
    const f=path.join(dist,p.slice(1)+'.html');
    await mkdir(path.dirname(f),{recursive:true});
    await writeFile(f,html,{flag:'wx'});
    entries.push('  <url>\n    <loc>'+url+'</loc>\n'+alternatives.map(([tag,href])=>'    <xhtml:link rel="alternate" hreflang="'+tag+'" href="'+href+'"/>\n').join('')+'  </url>\n');
  }
  if(entries.length!==12||!existing.includes('</urlset>'))throw Error('Invalid visit sitemap output');
  for(const l of langs){
    const es=l==='es', hub=path.join(dist,es?'es/contacto.html':'contact.html');
    const html=await readFile(hub,'utf8');
    if(!html.includes('</main>'))throw Error('Missing contact hub landmark: '+l);
    const section='<section class="page-section"><h2>'+(es?'Guías para llegar a nuestra clínica en Zona Río':'Travel guides to our clinic in Zona Río')+'</h2><ul>'+registry.map(item=>'<li>'+link(route(l,item),item[l][1])+'</li>').join('')+'</ul></section>';
    await writeFile(hub,html.replace('</main>',section+'</main>'));
  }
  await writeFile(sitemap,existing.replace('</urlset>',entries.join('')+'</urlset>'));
}
