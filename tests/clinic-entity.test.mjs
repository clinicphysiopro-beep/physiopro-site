import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const base='https://physioprotijuana.com';
const protectedRoots=['es/fuerza-y-acondicionamiento','strength-conditioning','es/entrenamiento-personalizado','static/night'];
const dist=path.resolve('dist');
const named=(source)=>[...source.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m=>{
  const j=JSON.parse(m[1]); return j['@graph']??(Array.isArray(j)?j:[j]);
});
const inDist=(u)=>path.join(dist,(new URL(u)).pathname.replace(/^\//,'').replace(/\/$/,'/index').replace(/^$/,'index')+'.html');

test('each canonical clinic schema in the sitemap uses the same real entity, price scope and area',async()=>{
  const xml=await readFile(path.join(dist,'sitemap.xml'),'utf8');
  const routes=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.ok(routes.length>=110);
  let clinicNodes=0;
  for(const url of routes){
    const source=await readFile(inDist(url),'utf8');
    const clinics=named(source).filter(x=>x?.['@type']==='MedicalClinic'&&x['@id']===base+'/#clinic');
    for(const c of clinics){
      clinicNodes++;
      assert.equal(c.name,'PhysioPro Rehab & Performance');
      assert.equal(c.telephone,'+52-663-487-5859');
      assert.equal(c.address.streetAddress,'José María Velasco 2632, Zona Urbana Río Tijuana');
      assert.equal(c.address.postalCode,'22010');
      assert.equal(c.address.addressCountry,'MX');
      assert.equal(c.medicalSpecialty,'https://schema.org/Physiotherapy');
      assert.deepEqual(c.areaServed,{'@type':'City',name:'Tijuana'});
      assert.equal(c.openingHoursSpecification[0].opens,'07:00');
      assert.equal(c.openingHoursSpecification[0].closes,'19:00');
      assert.equal(c.openingHoursSpecification[1].closes,'15:00');
      assert.match(c.hasMap,/query_place_id=ChIJGVcHMnRJ2YARQO8Mq7sJ0Zs/);
      assert.ok(c.sameAs.includes(c.hasMap));
      assert.ok(c.sameAs.every(u=>!/(doctoralia|tiktok|UCRDX)/i.test(u)));
      const founder=c.founder.sameAs?c.founder:named(source).find(n=>n?.['@id']===c.founder['@id']);
      assert.match(founder.sameAs[0],/^https:\/\/www\.doctoralia\.com\.mx\/perfil\//);
      assert.ok(!['geo','aggregateRating','review','priceRange','potentialAction'].some(k=>Object.hasOwn(c,k)));
      assert.equal(c.currenciesAccepted,'MXN');
      assert.equal(c.paymentAccepted,new URL(url).pathname.startsWith('/es/')?'Efectivo en MXN, transferencia SPEI':'Cash in MXN, SPEI transfer');
      const offers=c.hasOfferCatalog.itemListElement;
      assert.equal(offers.length,5);
      assert.deepEqual(offers.filter(o=>Object.hasOwn(o,'price')).map(o=>[o.price,o.priceCurrency]),[[750,'MXN']]);
      assert.match(offers[0].itemOffered.url,/\/(primera-sesion|first-session)$/);
      for(const offer of offers){
        assert.equal(offer.itemOffered['@type'],'Service');
        assert.equal(offer.itemOffered.provider['@id'],c['@id']);
        await readFile(inDist(offer.itemOffered.url));
      }
    }
  }
  assert.ok(clinicNodes>=105);
  console.log(`Validated ${clinicNodes} exact clinic nodes across ${routes.length} sitemap URLs`);
});

test('exercise funnel build touches only expected landing HTML; assets remain byte-identical',async()=>{
  let checked=0;
  async function visit(root) {
    for(const e of await readdir(root,{withFileTypes:true})){
      const f=path.join(root,e.name);
      if(e.isDirectory())await visit(f);
      else {
        const output=await readFile(path.join(dist,f));
        if (/index\.html$/.test(f) && !f.startsWith('static')) {
          const html=output.toString('utf8');
          assert.match(html, /<style data-ep-inline>/, f);
          assert.match(html, /<meta name="robots" content="noindex, nofollow, noarchive">/, f);
          assert.match(html, /https:\/\/wa\.me\/526634875859\?text=/, f);
          assert.doesNotMatch(html, /<iframe[^>]+youtube|connect\.facebook\.net|\/api\/meta-capi/, f);
        } else assert.ok(output.equals(await readFile(f)), f);
        checked++;
      }
    }
  }
  for(const directory of protectedRoots) await visit(directory);
  assert.ok(checked>=33);
  console.log(`Verified ${checked} protected files`);
});
