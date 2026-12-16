import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const window={};
runInNewContext(readFileSync(new URL('../static/night/js/snc-attribution.js',import.meta.url),'utf8'),{window,URLSearchParams});
const a=window.sncAttribution;
const q='?utm_campaign=ep_3_months_launch_tj&utm_content=ep3_n1_structure&fbclid=test-QA';
test('EP-N1 survives first-party routing without exposing click IDs in message content',()=>{
  const params=a.fromSearch(q);
  assert.equal(a.waTag(params),' (Ref: EP-N1)');
  assert.match(a.toQuery(params,q),/fbclid=test-QA/);
  assert.equal(params.fbclid,undefined);
  assert.doesNotMatch(a.toQuery(a.fromSearch('?fbclid=test-QA'),'?fbclid=test-QA'),/fbclid/);
  assert.doesNotMatch(a.toQuery(params,q.replace('test-QA','bad%3Cscript')),/fbclid/);
  assert.equal(a.waTag(a.fromSearch(q.replace('ep_3_months_launch_tj','unrelated'))),'');
});
