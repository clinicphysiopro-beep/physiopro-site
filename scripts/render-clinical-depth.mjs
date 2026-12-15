import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
const sourceMap={
 'acl-knee-rehab-tijuana':'acl',
 'sciatica-low-back-pain-tijuana':'sciatica',
 'shoulder-rehab-tijuana':'shoulder',
 'sports-running-physical-therapy-tijuana':'running',
 'post-surgical-rehab-tijuana':'postop',
 'ankle-sprain-rehab-tijuana':'ankle',
 'physical-therapy-near-san-diego-border':'border',
};
const esc=v=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const strings=x=>Array.isArray(x)?x.flatMap(strings):typeof x==='string'?[x]:[];
const words=s=>(s.match(/[\p{L}]+(?:[’'-][\p{L}]+)*/gu)||[]).length;
const graphTag=/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/i;
const styles='<style>@font-face{font-family:PPManrope;src:url(/static/clinical-fonts/manrope-latin.woff2) format("woff2");font-display:swap;font-weight:400 800}@font-face{font-family:PPMontserrat;src:url(/static/clinical-fonts/montserrat-latin.woff2) format("woff2");font-display:swap;font-weight:700 800}.pp-phase{background:#121417!important;font-family:PPManrope,Manrope,system-ui,sans-serif!important}.pp-phase h1,.pp-phase h2,.pp-phase h3{font-family:PPMontserrat,Montserrat,system-ui,sans-serif}.pp-phase .pp-intro h1{font-family:PPMontserrat,Montserrat,system-ui,sans-serif}.pp-phase .pp-intro{background:#191c20}.pp-phase .pp-btn{background:#ff7a00}.pp-phase .pp-depth-stage h3,.pp-phase .pp-intro h1{text-transform:uppercase}.pp-phase .pp-depth-stage{padding:1rem;outline:1px solid #34383d;border-radius:.45rem;margin:1rem 0}.pp-phase .pp-depth-stage h3{color:#ff7a00}.pp-phase .pp-guide-table{width:100%;table-layout:fixed;border-collapse:collapse}.pp-phase .pp-guide-table th,.pp-phase .pp-guide-table td{text-align:start;vertical-align:top;padding:.55rem;border:1px solid #595d65;overflow-wrap:anywhere}.pp-phase .pp-guide-table thead{background:#242831}.pp-phase .pp-guide-table caption{text-align:start;margin:.45rem 0}.pp-phase .pp-depth-faq h3{margin-top:1.15em}</style>';
const required=(a,n)=>Array.isArray(a)&&a.length>=n;
const paragraphs=a=>a.map(p=>'<p>'+esc(p)+'</p>').join('');
const section=(header,inside,extra='')=>'<section class="pp-shell pp-section '+extra+'"><h2>'+esc(header)+'</h2>'+inside+'</section>';
function table(rows,cap,headers){
  return '<table class="pp-guide-table"><caption>'+esc(cap)+'</caption><thead><tr>'+headers.map(t=>'<th scope="col">'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([key,val])=>'<tr><th scope="row">'+esc(key)+'</th><td>'+esc(val)+'</td></tr>').join('')+'</tbody></table>';
}
export async function renderClinicalDepth(dist){
  const registry=JSON.parse(await readFile(new URL('../content/articles.json',import.meta.url),'utf8'));
  if(registry.length!==7)throw Error('Expected seven Phase 4 pairs');
  const counts={};
  for(const pair of registry){
    const id=sourceMap[pair.en.slug];
    if(!id)throw Error('No reviewed editorial source mapping '+pair.en.slug);
    const doc=JSON.parse(await readFile(new URL('../content/clinical-depth/'+id+'.json',import.meta.url),'utf8'));
    for(const l of ['es','en']){
      const a=doc[l], es=l==='es', route='/'+l+'/'+pair[l].slug;
      const count=Object.entries(a??{}).filter(([k])=>k!=='sources').flatMap(([,v])=>strings(v)).reduce((n,s)=>n+words(s),0);
      if(count<1450||count>2200||!required(a.intro,1)||a.stages?.length!==4||a.stages.some(x=>!Array.isArray(x)||x.length<2)||!required(a.triage,3)||!required(a.milestones,3)||!Array.isArray(a.plan)||a.faq?.length!==8||new Set(a.faq.map(([q])=>q)).size!==8||!required(a.sources,2))throw Error('Incomplete clinical content or word range '+route+': '+count);
      for(const group of [a.triage,a.milestones,a.faq,a.sources]){
        if(group.some(x=>!Array.isArray(x)||x.length!==2||x.some(v=>typeof v!=='string'||!v.trim())))throw Error('Bad clinical row '+route);
      }
      const sources=a.sources.map(([title,url])=>{
        const ref=new URL(url);
        if(ref.protocol!=='https:'||ref.username||ref.password)throw Error('Invalid clinical reference '+route);
        return '<li><a href="'+esc(url)+'">'+esc(title)+'</a></li>';
      }).join('');
      const encodedFAQ=a.faq.map(([question,answer])=>({'@type':'Question',name:question,acceptedAnswer:{'@type':'Answer',text:answer}}));
      const body=section(es?'Cómo usar esta guía':'How to use this guide',paragraphs(a.intro))
        +section(es?'Las cuatro etapas de PhysioPro':'The four PhysioPro stages',a.stages.map(([t,...ps],i)=>'<div class="pp-depth-stage"><h3>'+String(i+1).padStart(2,'0')+' · '+esc(t.replace(/^0?[1-4]\s*[.·:–-]\s*/,''))+'</h3>'+paragraphs(ps)+'</div>').join(''))
        +section(es?'Cuándo buscar otro tipo de atención':'When to seek a different level of care',table(a.triage,es?'Orientación general, no diagnóstico.':'General guidance, not a diagnosis.',es?['Lo que notas','Qué hacer']:['What you notice','Next step']))
        +section(es?'Ventanas de revisión funcional':'Functional milestones to review',table(a.milestones,es?'Plazos orientativos: no son pronósticos ni autorizan volver al deporte.':'Illustrative review windows, not a forecast or clearance.',es?['Momento','Qué revisar']:['Review window','What to review'])+paragraphs(a.plan))
        +section(es?'Preguntas frecuentes':'Frequently asked questions',a.faq.map(([q,v])=>'<h3>'+esc(q)+'</h3><p>'+esc(v)+'</p>').join(''),'pp-depth-faq')
        +section(es?'Fuentes de la guía':'Clinical and practical references','<ul>'+sources+'</ul>');
      const file=path.join(dist,route.slice(1)+'.html');
      let html=await readFile(file,'utf8');
      const start=html.indexOf('<section class="pp-shell pp-section"><h2>'+(es?'Cómo avanzamos':'How we progress'));
      const end=html.indexOf('<section class="pp-shell pp-section"><h2>'+(es?'Más información':'Explore more'),start+1);
      if(start<0||end<0||!graphTag.test(html))throw Error('Original clinical sections missing '+route);
      html=html.slice(0,start)+body+html.slice(end);
      html=html.replace(graphTag,(_,open,raw,close)=>{
        const graph=JSON.parse(raw);
        const faq=graph['@graph'].find(n=>n['@type']==='FAQPage');
        if(!faq)throw Error('Missing FAQ graph '+route);
        faq.mainEntity=encodedFAQ;
        return open+JSON.stringify(graph).replaceAll('<','\\u003c')+close;
      });
      await writeFile(file,html.replace('</head>',styles+'</head>'));
      counts[route]=count;
    }
  }
  return counts;
}
