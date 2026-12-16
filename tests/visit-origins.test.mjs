import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const root=new URL('../',import.meta.url), site='https://physioprotijuana.com';
const read=f=>readFile(new URL(f,root),'utf8');
test('bilingual travel guide output, sitemap parity and contact discovery',async()=>{
  execFileSync(process.execPath,['scripts/build-cloudflare-pages.mjs'],{cwd:root});
  const data=JSON.parse(await read('content/visit-origins.json'));
  const sitemap=await read('dist/sitemap.xml'), llms=await read('dist/llms.txt');
  const locations=[...sitemap.matchAll(/<loc>([^<]+)/g)].map(x=>x[1]);
  assert.equal(locations.length,130);
  assert.equal(new Set(locations).size,130);
  const uniqueTravelAdvice=new Set();
  for(const lang of ['es','en']){
    const hub=await read(lang==='es'?'dist/es/contacto.html':'dist/contact.html');
    for(const item of data){
      const [slug,title,first,second,q,a]=item[lang];
      const route='/'+lang+'/'+slug, url=site+route;
      for(const paragraph of [first,second]){assert(!uniqueTravelAdvice.has(paragraph));uniqueTravelAdvice.add(paragraph)}
      const html=await read('dist'+route+'.html');
      const block=sitemap.split('<url>').find(x=>x.includes('<loc>'+url+'</loc>'));
      assert(block,route);
      assert(html.includes('rel="canonical" href="'+url+'"'));
      assert(html.includes('<h1>'+title+'</h1>'));
      assert(hub.includes('href="'+route+'"'));
      assert(llms.includes(']('+url+')'));
      assert(html.includes('<h2>'+q+'</h2><p>'+a+'</p>'));
      for(const [tag,l] of [['es','es'],['es-MX','es'],['en','en'],['en-US','en'],['x-default','en']]){
        const href=site+'/'+l+'/'+item[l][0], attrs='hreflang="'+tag+'" href="'+href+'"';
        assert(html.includes(attrs));assert(block.includes(attrs));
      }
      assert.match(html,/José María Velasco 2632/);
      assert.doesNotMatch(html,/<meta[^>]+noindex/i);
      const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1])['@graph'];
      const faq=graph.find(n=>n['@type']==='FAQPage'), crumbs=graph.find(n=>n['@type']==='BreadcrumbList');
      assert.equal(faq.mainEntity[0].name,q);
      assert.equal(faq.mainEntity[0].acceptedAnswer.text,a);
      assert.equal(crumbs.itemListElement.at(-1).item,url);
    }
  }
});
