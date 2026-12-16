#!/usr/bin/env python3
# Refresh checked-in critical CSS from static/website.css and generated HTML.
# Run after npm run build from the repository root, with Playwright and Chrome installed.
from pathlib import Path
from playwright.sync_api import sync_playwright
import re, sys
root=Path.cwd()
css=(root/'static/website.css').read_text()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True)
 page=b.new_page()
 page.route('**/*',lambda r:r.abort())
 groups = [('home',['index.html','es/index.html']),('clinical',['en/acl-knee-rehab-tijuana.html','es/tratamiento-ciatica-espalda-baja-tijuana.html']),('pricing',['es/precio-fisioterapia-tijuana.html'])]
 for name,paths in groups:
  if len(sys.argv) > 1 and name not in sys.argv[1:]: continue
  found=[]
  for path in paths:
   source=(root/'dist'/path).read_text()
   page.set_content(re.sub(r'<script\b[^>]*>.*?</script>','',source,flags=re.S|re.I),wait_until='domcontentloaded')
   found.append(page.evaluate(r'''([css,name])=>{
     const sheet=new CSSStyleSheet();sheet.replaceSync(css);
     const include=[document.documentElement,...document.querySelectorAll('body, .site-shell, main, .topbar, .topbar *, .hero, .hero *, .skip-link, .skip-to-content, .sticky-whatsapp, .pp-top, .pp-top *, .pp-intro, .pp-intro *, .pp-phase main > section:nth-child(2), .pp-phase main > section:nth-child(2) *' + (name === 'pricing' ? ', .page-hero, .page-hero *, .page-hero + section, .page-hero + section *' : ''))];
     const matches=s=>{
       s=s.replace(/::[\w-]+(?:\([^)]*\))?/g,'').replace(/:(?:focus-visible|focus-within|focus|hover|active|visited|link|checked|target)\b/g,'');
       try{return include.some(el=>el.matches(s));}catch{return false;}
     };
     const walk=(rules,prefix='')=>Array.from(rules).flatMap((r,i)=>{
        const id=prefix+i;
        if(r.selectorText)return matches(r.selectorText)?[id]:[];
        if(r instanceof CSSMediaRule || r instanceof CSSSupportsRule)return walk(r.cssRules,id+'.');
        return r instanceof CSSKeyframesRule ? [id] : [];
     });
     return walk(sheet.cssRules);
   }''',[css,name]))
  output=page.evaluate(r'''([css,ids])=>{
    const keep=new Set(ids.flat());const sheet=new CSSStyleSheet();sheet.replaceSync(css);
    const walk=(rules,prefix='')=>Array.from(rules).map((r,i)=>{
      const id=prefix+i;
      if(r instanceof CSSMediaRule || r instanceof CSSSupportsRule){const inner=walk(r.cssRules,id+'.');return inner?r.cssText.split('{')[0]+'{'+inner+'}':'';}
      return keep.has(id)?r.cssText:'';
    }).filter(Boolean).join('\n');
    return walk(sheet.cssRules);
  }''',[css,found])
  (root/'release/organic-critical'/f'{name}.css').write_text('\n'.join(line.rstrip() for line in output.replace('url("./','url("/static/').splitlines())+'\n')
 b.close()
