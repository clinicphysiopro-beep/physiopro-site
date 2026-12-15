'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const registry = require('../content/articles.json');
const root = process.env.CANDIDATE || 'http://127.0.0.1:19422';
const base = process.env.BASELINE || 'http://127.0.0.1:19423';
const origin = 'https://physioprotijuana.com';
const gym = '/static/images/v3/gym.jpg';
async function view(browser, endpoint, url, mobile, run) {
  const context = await browser.newContext({ viewport: mobile ? {width:390,height:844} : {width:1440,height:900}, isMobile: mobile, hasTouch: mobile });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === endpoint ? route.continue() : route.fulfill({status:200,body:''}));
    const p = await context.newPage();
    await p.addInitScript(() => {
      window.qa = {lcp: 0, cls: 0};
      new PerformanceObserver(l => { for (const e of l.getEntries()) { window.qa.lcp = e.startTime; window.qa.lcpElement = e.element?.tagName; } }).observe({type:'largest-contentful-paint',buffered:true});
      new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.qa.cls += e.value; }).observe({type:'layout-shift',buffered:true});
    });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    if (url === '/' && mobile) {
      const cdp = await context.newCDPSession(p);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:45,downloadThroughput:200000,uploadThroughput:93750,connectionType:'cellular4g'});
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    }
    assert.equal((await p.goto(endpoint+url,{waitUntil:'networkidle'})).status(),200);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),0);
    await run(p);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
}
(async () => {
  const browser = await chromium.launch();
  let pages = 0;
  const homepage = [];
  try {
    for (const pair of registry) for (const lang of ['en','es']) for (const mobile of [true,false]) {
      const route = '/' + lang + '/' + pair[lang].slug;
      await view(browser,root,route,mobile,async p => {
        const graph = JSON.parse(await p.locator('script[type="application/ld+json"]').textContent())['@graph'];
        const [clinic,faq,crumb] = graph;
        assert.equal(clinic['@type'],'MedicalClinic');
        assert.equal(clinic.address.streetAddress,'José María Velasco 2632');
        assert.equal(clinic.telephone,'+52-663-487-5859');
        assert.equal(clinic['@id'],origin+'/#clinic');
        assert.deepEqual(clinic.contactPoint.availableLanguage,['Spanish','English']);
        assert.equal(clinic.geo, undefined);
        assert.equal(clinic.openingHoursSpecification.length,2);
        assert.equal(faq['@type'],'FAQPage');
        assert.match(faq.mainEntity[1].acceptedAnswer.text,/\$750 MXN/);
        const visibleFAQ = await p.locator('.pp-phase details').allTextContents();
        faq.mainEntity.forEach((x,i) => assert.ok(visibleFAQ[i].includes(x.acceptedAnswer.text)));
        assert.equal(crumb['@type'],'BreadcrumbList');
        assert.deepEqual(crumb.itemListElement.map(x=>[x.position,x.item]),[[1,origin+(lang==='es'?'/es/':'/')],[2,origin+route]]);
        assert.equal(await p.locator('link[rel="canonical"]').getAttribute('href'),origin+route);
        for (const l of ['en','es']) assert.equal(await p.locator('link[hreflang="'+l+'"]').getAttribute('href'),origin+'/'+l+'/'+pair[l].slug);
        pages++;
      });
    }
    for (const mobile of [true,false]) for(let n=0; n<3; n++) for (const endpoint of n%2?[root,base]:[base,root]) {
      await view(browser,endpoint,'/',mobile,async p => {
        const before = await p.evaluate(path=>({ ...window.qa,gymFetched: performance.getEntriesByName(location.origin+path).map(x=>x.initiatorType)}),gym);
        assert.equal(await p.locator('link[rel=preload][href$="gym.jpg"]').count(),endpoint===base?1:0);
        if (endpoint===root) assert.ok(before.gymFetched.every(type=>type==='img'));
        await p.locator('img[src$="gym.jpg"]').scrollIntoViewIfNeeded();
        await p.waitForFunction(() => document.querySelector('img[src$="gym.jpg"]').naturalWidth>0);
        homepage.push({mobile,stage:endpoint===base?'baseline':'candidate',...before});
      });
    }
    console.log(JSON.stringify({pages,homepage},null,2));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
