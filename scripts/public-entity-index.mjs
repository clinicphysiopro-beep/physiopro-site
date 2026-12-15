import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {buildClinicSchema} from './clinic-entity.mjs';

const site='https://physioprotijuana.com';
const clinicId=site+'/#clinic', personId=site+'/#leonardo', websiteId=site+'/#website';
const schemaScript=/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
const excluded=/^\/(?:es\/(?:fuerza-y-acondicionamiento|entrenamiento-personalizado)(?:\/|$)|strength-conditioning(?:\/|$)|static\/night(?:\/|$))/;
const encode=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const norm=value=>String(value??'').normalize('NFC').replace(/\s+/g,' ').trim();
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',mdash:'—',ndash:'–',hellip:'…',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',middot:'·',aacute:'á',eacute:'é',iacute:'í',oacute:'ó',uacute:'ú',ntilde:'ñ',uuml:'ü',iquest:'¿',iexcl:'¡'};
function decode(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(all,k)=>{
    if(k[0]!=='#')return entities[k]??entities[k.toLowerCase()]??all;
    const n=k[1]?.toLowerCase()==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);
    return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
  });
}
const text=s=>norm(decode(s.replace(/<[^>]+>/g,' ')));
const allowedTags=new Set(['h1','h2','h3','h4','p','li','summary','dt','dd','figcaption','blockquote','caption','tr']);
const neverVisible=new Set(['script','style','noscript','template','svg','iframe','form','button','select','input','textarea','nav','dialog']);
const voidTags=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
function visibleMain(html) {
  // Purpose-built scanner for the site's static HTML, not a JS/DOM execution path.
  const body=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1];
  if(!body)throw Error('Missing published main landmark');
  const lines=[], stack=[];
  let active=null, hidden=0, all='';
  const chunks=body.match(/<!--[\s\S]*?-->|<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g)||[];
  for(const chunk of chunks){
    if(chunk.startsWith('<!--'))continue;
    const tag=chunk.match(/^<(\/)?([a-z][\w:-]*)\b/i);
    if(!tag){
      if(!hidden&&!chunk.startsWith('<')){
        const value=decode(chunk);
        all+=value+' ';
        if(active)active.text+=value+' ';
      }
      continue;
    }
    const name=tag[2].toLowerCase();
    if(tag[1]){
      const index=stack.findLastIndex(e=>e.name===name);
      if(index<0)continue;
      while(stack.length>index){
        const entry=stack.pop();
        if(entry.hide)hidden--;
        if(entry===active){const val=norm(active.text); if(val)lines.push({tag:active.name,text:val}); active=null;}
      }
    }else{
      const hide=neverVisible.has(name)||/\s(?:hidden(?=\s|[=>])|aria-hidden\s*=\s*["']true["']|style\s*=\s*["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden))/i.test(chunk);
      if(voidTags.has(name)||chunk.endsWith('/>'))continue;
      const entry={name,hide,text:''}; stack.push(entry);
      if(hide)hidden++;
      if(!hidden&&!active&&allowedTags.has(name))active=entry;
    }
  }
  return {all:norm(all),lines};
}

function extractNodes(html) {
  const nodes=[...html.matchAll(schemaScript)].flatMap(([,raw])=>{
    const graph=JSON.parse(raw);
    return Array.isArray(graph)?graph:(graph['@graph']??[graph]);
  });
  return nodes.map(node=>{const {'@context':context,...rest}=node;return rest;});
}

function fileFromCanonical(dist,url) {
  const parsed=new URL(url);
  if(parsed.origin!==site||parsed.search||parsed.hash||!/^\/[a-z0-9/_-]*$/.test(parsed.pathname))throw Error('Invalid public canonical '+url);
  if(excluded.test(parsed.pathname))return null;
  return path.join(dist,parsed.pathname.endsWith('/')?parsed.pathname.slice(1)+'index.html':parsed.pathname.slice(1)+'.html');
}
function routeTitle(html) {return text(html.match(/<title\b[^>]*>(.*?)<\/title>/is)?.[1]||'');}
const knownClinicalLegacy=new Set([
 '/knee-pain','/back-pain','/shoulder-pain','/neck-pain','/post-surgical-rehab',
 '/es/dolor-de-rodilla','/es/dolor-de-espalda','/es/dolor-de-hombro','/es/dolor-de-cuello','/es/rehabilitacion-postquirurgica',
]);

function assembleGraph(html,url,body,es,allowClinical) {
  const nodes=extractNodes(html);
  const clinic=buildClinicSchema(nodes.find(n=>n['@id']===clinicId&&n['@type']==='MedicalClinic'),es);
  const founder={...clinic.founder,'@id':personId};
  clinic.founder={'@id':personId};
  const lang=es?'es-MX':'en-US';
  const displayed=body.all.toLocaleLowerCase();
  const shows=value=>!!value&&displayed.includes(norm(decode(value)).toLocaleLowerCase());
  const heading=body.lines.find(x=>x.tag==='h1')?.text||routeTitle(html);
  let pageType=nodes.find(n=>['ContactPage','CollectionPage'].includes(n['@type']))?.['@type']||'WebPage';
  if(allowClinical)pageType='MedicalWebPage';
  const page={'@type':pageType,'@id':url,url,name:heading,inLanguage:lang,isPartOf:{'@id':websiteId},publisher:{'@id':clinicId}};
  const extras=[];
  const seen=new Set([clinicId,personId,websiteId,url]);
  const claimedFAQ=new Set();
  const visibleFAQ=nodes.filter(n=>n['@type']==='FAQPage').flatMap(n=>n.mainEntity??[]).filter(q=>{
    const name=norm(q?.name).toLowerCase();
    if(claimedFAQ.has(name)||!shows(q?.name)||!shows(q?.acceptedAnswer?.text))return false;
    claimedFAQ.add(name); return true;
  }).map(q=>({'@type':'Question',name:q.name,acceptedAnswer:{'@type':'Answer',text:q.acceptedAnswer.text}}));
  if(visibleFAQ.length){
    const id=url+'#faq'; extras.push({'@type':'FAQPage','@id':id,mainEntity:visibleFAQ,isPartOf:{'@id':url},inLanguage:lang}); seen.add(id);
  }
  // Publish only a simple home -> page trail for a real inner page with a
  // verified home link in its published HTML, never invent a parent directory.
  const root=es?'/es/':'/';
  if(new URL(url).pathname!==root&&heading&&new RegExp('href=["\']'+root+'["\']','i').test(html)){
    const id=url+'#breadcrumbs'; page.breadcrumb={'@id':id}; seen.add(id);
    extras.push({'@type':'BreadcrumbList','@id':id,itemListElement:[
      {'@type':'ListItem',position:1,name:es?'Inicio':'Home',item:site+root},
      {'@type':'ListItem',position:2,name:heading,item:url},
    ]});
  }
  for(const node of nodes){
    // Keep existing editorial Article nodes only; generic legacy page/person
    // fragments are intentionally replaced and cannot conflict with stable IDs.
    if(node['@type']!=='Article')continue;
    const id=node['@id']??url+'#article'; if(seen.has(id))continue;
    const {author,publisher,mainEntityOfPage,...article}=node;
    const sourceAuthor=author?.['@id']===personId||/^Leonardo Machado$/i.test(author?.name??'')?personId:
      author?.['@id']===clinicId||author?.name===clinic.name?clinicId:null;
    seen.add(id); extras.push({...article,'@id':id,...(sourceAuthor?{author:{'@id':sourceAuthor}}:{}),publisher:{'@id':clinicId},mainEntityOfPage:{'@id':url}});
  }
  return [clinic,founder,{'@type':'WebSite','@id':websiteId,url:site+'/',name:clinic.name,inLanguage:['es-MX','en-US'],publisher:{'@id':clinicId}},page,...extras];
}

export async function buildPublicEntityIndex(dist) {
  const sitemap=await readFile(path.join(dist,'sitemap.xml'),'utf8');
  const registry=JSON.parse(await readFile(new URL('../content/articles.json',import.meta.url),'utf8'));
  const explicit=await readFile(new URL('../content/clinical-schema-routes.json',import.meta.url),'utf8')
    .then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
  if(!Array.isArray(explicit)||explicit.some(r=>typeof r!=='string'||!/^\/(?:en|es)\/[a-z0-9-]+$/.test(r)||excluded.test(r)))throw Error('Invalid clinical schema route list');
  const conditionRoutes=new Set([...knownClinicalLegacy,...explicit]);
  // The Phase 4 border pair is logistical rather than condition-specific.
  for(const pair of registry) for(const lang of ['es','en']) if(!/(?:garita|border)/i.test(pair[lang].slug))conditionRoutes.add('/'+lang+'/'+pair[lang].slug);
  const urls=[...sitemap.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(([,u])=>u.trim());
  if(!urls.length||new Set(urls).size!==urls.length)throw Error('Missing or duplicated public sitemap URLs');
  if(explicit.some(r=>!urls.includes(site+r)))throw Error('Clinical schema entry is not a public canonical');
  const blocks=[];
  let clinical=0, faq=0, covered=0;
  for(const url of urls){
    const file=fileFromCanonical(dist,url);
    if(!file)continue;
    const html=await readFile(file,'utf8');
    if(/<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=["'][^"']*\bnoindex\b/i.test(html))continue;
    const canon=html.match(/<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)["']/i)?.[1];
    if(canon!==url)throw Error('Sitemap and page canonical disagree: '+url);
    const main=visibleMain(html);
    const es=new URL(url).pathname.startsWith('/es/');
    const allowClinical=conditionRoutes.has(new URL(url).pathname);
    const graph=assembleGraph(html,url,main,es,allowClinical);
    if(allowClinical)clinical++;
    if(graph.some(n=>n['@type']==='FAQPage'))faq++;
    const cleaned=html.replace(schemaScript,'');
    await writeFile(file,cleaned.replace(/<\/head>/i,'<script type="application/ld+json">'+encode({'@context':'https://schema.org','@graph':graph})+'</script>\n</head>'));
    const lines=[...new Set(main.lines.map(({tag,text})=>(/^h[2-4]$/.test(tag)?'### ':'')+text))].filter(x=>x.length);
    const displayTitle=main.lines.find(x=>x.tag==='h1')?.text||routeTitle(html);
    blocks.push(['## '+displayTitle,url,'',...lines].join('\n\n'));
    covered++;
  }
  const introduction=['# PhysioPro Rehab & Performance — Public site text','This file is a convenience export of published canonical page content. See the linked HTML for the source of record. This is not a Google ranking factor, a promise of AI citation, or medical advice. No private clinic materials are included.','Index: https://physioprotijuana.com/llms.txt'];
  await writeFile(path.join(dist,'llms-full.txt'),[...introduction,...blocks].join('\n\n---\n\n')+'\n');
  const index=path.join(dist,'llms.txt');
  const list=(await readFile(index,'utf8')).trimEnd();
  await writeFile(index,list+'\n\n- [Full public text export]('+site+'/llms-full.txt)\n');
  return {covered,clinical,faq};
}
