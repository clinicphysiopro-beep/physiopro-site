import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';

const base='https://physioprotijuana.com';
const id=base+'/#clinic';
const outputDir=process.env.PHYSIOPRO_DIST||'dist';
const fileFor=url=>{
  const r=new URL(url).pathname.slice(1);
  return path.join(outputDir,r===''||r.endsWith('/')?r+'index.html':r+'.html');
};
test('publishable site text and stable single-graph entities cover the whole public sitemap',async()=>{
  const xml=await readFile(path.join(outputDir,'sitemap.xml'),'utf8');
  const routes=[...xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map(x=>x[1]);
  const full=await readFile(path.join(outputDir,'llms-full.txt'),'utf8');
  const fullCanonicals=full.split('\n').filter(line=>/^https:\/\/physioprotijuana\.com\/[a-z0-9/_-]*$/.test(line));
  assert.deepEqual(fullCanonicals,routes);
  assert.doesNotMatch(full,/<script|application\/ld\+json|\/home\/physioproclinic|BEGIN .*PRIVATE KEY|CLOUDFLARE_API_TOKEN/i);
  assert.match(full,/not a Google ranking factor/);
  const pages=new Map();
  let qa=0;
  for(const url of routes){
    const src=await readFile(fileFor(url),'utf8');
    const scripts=[...src.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    assert.equal(scripts.length,1,url);
    const graph=JSON.parse(scripts[0][1])['@graph'];
    assert.equal(new Set(graph.map(x=>x['@id'])).size,graph.length,url);
    pages.set(url,graph);
    const clinic=graph.find(n=>n['@id']===id);
    assert.equal(clinic['@type'],'MedicalClinic');
    assert.equal(clinic.medicalSpecialty,'https://schema.org/Physiotherapy');
    assert.deepEqual(clinic.areaServed,{'@type':'City',name:'Tijuana'});
    assert.equal(clinic.geo,undefined);
    const offer=clinic.hasOfferCatalog.itemListElement.filter(o=>o.price);
    assert.deepEqual(offer.map(x=>[x.price,x.priceCurrency]),[[750,'MXN']]);
    assert.deepEqual(clinic.founder,{'@id':base+'/#leonardo'});
    assert.equal(graph.find(n=>n['@id']===base+'/#leonardo')['@type'],'Person');
    assert.equal(graph.find(n=>n['@id']===base+'/#website')['@type'],'WebSite');
    const canonicalPage=graph.find(n=>n['@id']===url);
    assert.equal(canonicalPage.url,url);
    const faq=graph.find(x=>x['@type']==='FAQPage');
    if(faq){assert.ok(faq.mainEntity.length);qa+=faq.mainEntity.length;}
    if(canonicalPage.breadcrumb){
      const crumb=graph.find(x=>x['@id']===canonicalPage.breadcrumb['@id']);
      assert.equal(crumb.itemListElement.at(-1).item,url);
    }
  }
  assert.ok(qa>0);
  assert.equal(pages.get(base+'/es/fisioterapia-rodilla-lca-tijuana').find(n=>n['@id']===base+'/es/fisioterapia-rodilla-lca-tijuana')['@type'],'MedicalWebPage');
  for(const route of ['/','/es/contacto','/en/physical-therapy-near-san-diego-border','/es/fisioterapia-zona-rio-tijuana-guia']){
    assert.notEqual(pages.get(base+route).find(n=>n['@id']===base+route)['@type'],'MedicalWebPage');
  }
  console.log(`${routes.length} publishable URLs and ${qa} matching FAQ questions`);
});
