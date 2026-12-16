import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = rel => readFile(new URL(`../dist/${rel}`, import.meta.url),'utf8');
test('organic templates preserve the shared stylesheet without a blocking default or a JavaScript requirement', async () => {
  for (const rel of ['index.html','es/index.html','en/acl-knee-rehab-tijuana.html']) {
    const html = await read(rel);
    assert.match(html, /<style data-organic-critical>/);
    assert.match(html, /website\.css" media="print" onload="this\.media='all'"/);
    assert.match(html, /<noscript><link rel="stylesheet" href="[^"]*website\.css"><\/noscript>/);
  }
  for (const rel of ['index.html','es/index.html']) {
    const html = await read(rel);
    assert.match(html, /gym-organic-mobile\.webp/);
    assert.match(html, /<script defer src="[^"]*website\.js">/);
    assert.match(html, /document\.addEventListener\('focusin', focusForm\)/);
    assert.match(html, /window\.addEventListener\('load'/);
    assert.match(html, /gtag\('config', 'G-PXDTD1M7WK'\)/);
    assert.doesNotMatch(html, /<script\b[^>]* src="https:\/\/(?:challenges\.cloudflare\.com|www\.googletagmanager\.com)/);
  }
  const travel = await read('en/physical-therapy-chula-vista-tijuana.html');
  assert.doesNotMatch(travel, /data-organic-critical|website\.css/);
  for (const rel of ['strength-conditioning/index.html','es/fuerza-y-acondicionamiento/index.html']) {
    assert.doesNotMatch(await read(rel), /data-organic-critical|gym-organic/);
  }
});
