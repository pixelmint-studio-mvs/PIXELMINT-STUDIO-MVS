import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const SITE_ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(SITE_ROOT, 'out');
const CONSOLE_OUT_DIR = path.join(SITE_ROOT, 'console', 'out');

function collectHtmlFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectHtmlFiles(full));
    else if (entry.name.endsWith('.html')) results.push(full);
  }
  return results;
}

test('Phase 7 responsive viewport, internal assets & privacy headers audit across built exports', (t) => {
  if (!fs.existsSync(OUT_DIR)) {
    t.skip('Run npm run build first before running export QA audit.');
    return;
  }

  const htmlFiles = collectHtmlFiles(OUT_DIR);
  assert.ok(htmlFiles.length >= 30, `Expected >= 30 static HTML files, found ${htmlFiles.length}`);

  const brokenRefs = [];
  let checkedContentPages = 0;
  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, 'utf8');
    if (html.includes('http-equiv="refresh"')) continue;
    checkedContentPages += 1;
    assert.ok(html.includes('name="viewport"'), `Missing mobile viewport meta in ${file}`);
    const assetMatches = html.matchAll(/(?:src|href)="(\/[^"?#]+)"/g);
    for (const match of assetMatches) {
      const urlPath = decodeURIComponent(match[1]);
      if (!urlPath || urlPath.startsWith('/api/')) continue;
      const diskPath = path.join(OUT_DIR, urlPath);
      const indexFallback = path.join(OUT_DIR, urlPath, 'index.html');
      const slashFallback = path.join(OUT_DIR, `${urlPath.replace(/\/$/, '')}.html`);
      if (!fs.existsSync(diskPath) && !fs.existsSync(indexFallback) && !fs.existsSync(slashFallback)) {
        brokenRefs.push(`${path.relative(OUT_DIR, file)} -> ${urlPath}`);
      }
    }
  }
  assert.ok(checkedContentPages >= 30, `Expected >= 30 rendered content HTML pages, found ${checkedContentPages}`);
  assert.deepEqual(brokenRefs, [], `Broken static asset/link targets found: ${brokenRefs.join(', ')}`);

  // Console export checks
  if (fs.existsSync(CONSOLE_OUT_DIR)) {
    const consoleHtmls = collectHtmlFiles(CONSOLE_OUT_DIR);
    assert.ok(consoleHtmls.length >= 8);
    for (const file of consoleHtmls) {
      const html = fs.readFileSync(file, 'utf8');
      assert.ok(html.includes('name="viewport"'), `Missing Console viewport in ${file}`);
      assert.ok(html.includes('noindex'), `Missing noindex directive in Console page ${file}`);
    }
  }

  // Mobile overflow safety check in stylesheets
  const globalsCss = fs.readFileSync(path.join(SITE_ROOT, 'src', 'app', 'globals.css'), 'utf8');
  assert.ok(globalsCss.includes('overflow-x: clip') || globalsCss.includes('overflow-x: hidden'));

  const pavilionCss = fs.readFileSync(path.join(SITE_ROOT, 'src', 'components', 'pavilion-hero.css'), 'utf8');
  assert.ok(pavilionCss.includes('overflow: clip'), 'Sticky hero stage must use overflow: clip for Chromium safety');

  // Verify preloader cannot leak permanent lock via initial data-stage
  const preloaderTsx = fs.readFileSync(path.join(SITE_ROOT, 'src', 'components', 'Preloader.tsx'), 'utf8');
  assert.ok(preloaderTsx.includes("node.dataset.stage = 'done'"));
});

test('homepage archive has a section-wide trail and no category controls or thumbnail strips', () => {
  const html = fs.readFileSync(path.join(OUT_DIR, 'index.html'), 'utf8');
  const start = html.indexOf('id="showcase-trail"');
  assert.ok(start >= 0);
  const section = html.slice(start, html.indexOf('</section>', start));
  assert.match(section, /^[^>]*><div[^>]*class="folio-trail"/);
  assert.match(section, /href="\/showcase\/"/);
  assert.doesNotMatch(section, /<img\b|<button\b|folio-table|folio-filters|filmstrip-card|archive-strip-wrap/);
});

test('About offers the full studio film with inline playback and native controls', () => {
  const html = fs.readFileSync(path.join(OUT_DIR, 'about', 'index.html'), 'utf8');
  const video = html.match(/<video\b[^>]*class="about-studio-film"[^>]*>[\s\S]*?<\/video>/i)?.[0];
  assert.ok(video, 'Expected a studio film player in the initial HTML');
  assert.match(video, /\bcontrols\b/i);
  assert.match(video, /\bplaysinline\b/i);
  assert.match(video, /<source[^>]+\/film\.mp4"/);
  assert.match(video, /<source[^>]+\/film\.webm"/);
  assert.doesNotMatch(video, /\/(?:sting|preview)\.mp4/);
});

test('Work loads the shared upcoming-projects layout and mascot on a direct visit', () => {
  const html = fs.readFileSync(path.join(OUT_DIR, 'work', 'index.html'), 'utf8');
  const start = html.indexOf('id="upcoming-projects"');
  assert.ok(start >= 0);
  const section = html.slice(start, html.indexOf('</section>', start));
  assert.match(section, /Explore the project[\s\S]*?<\/a><\/div><ul class="upcoming-list"/);
  assert.match(section, /<img[^>]*src="\/projects\/pixmint-bot-mascot.webp"/);
  const sheets = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)];
  assert.ok(sheets.some(([, sheet]) =>
    fs.readFileSync(path.join(OUT_DIR, sheet.split('?')[0]), 'utf8').includes('.upcoming .upcoming-list')
  ), 'The project list layout must ship with Work');
});

test('exported showcase wall uses each approved poster or logo once', () => {
  const html=fs.readFileSync(path.join(OUT_DIR,'showcase','index.html'),'utf8');
  const start=html.indexOf('class="pm-wall-rows"');
  const end=html.indexOf('<button',start);
  assert.ok(start>=0 && end>start);
  const files=[...html.slice(start,end).matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)].map(match=>match[1]);
  assert.ok(files.length>=3);
  const projects=files.map(file=>{
    assert.match(file,/^\/media\/(posters|logos)\//);
    return file.split('/')[3];
  });
  assert.equal(new Set(projects).size,projects.length);
});

test('registration uses the phone, laptop and desktop grid at the intended widths', async () => {
  const {default:postcss}=await import('postcss');
  const css=fs.readFileSync(path.join(SITE_ROOT,'src/components/programmes/registration.css'),'utf8');
  const stylesheet=postcss.parse(css);
  for (const [width,columns,fields] of [[360,1,1],[390,1,1],[768,2,2],[1366,2,2],[1920,2,2]]) {
    const grid={};
    stylesheet.walkRules(rule=>{
      if(!['.programme-registration','.reg-fields'].includes(rule.selector))return;
      if(rule.parent.type==='atrule'){
        const max=rule.parent.params.match(/max-width:\s*(\d+)px/);
        if(max && width>Number(max[1]))return;
      }
      rule.walkDecls('grid-template-columns',declaration=>{grid[rule.selector]=declaration.value});
    });
    const twoTracks=(value)=>/repeat\(2|\)\s+minmax\(/.test(value)?2:1;
    assert.equal(twoTracks(grid['.programme-registration']),columns,'form width '+width);
    assert.equal(twoTracks(grid['.reg-fields']),fields,'field width '+width);
  }
});

test('anniversary clock changes exactly at IST midnight and the verifier ships in the export',async()=>{
  const {getAnniversaryClock,announcementProgress}=await import('../src/components/anniversary/campaign-clock.ts');
  const at=date=>getAnniversaryClock(Date.parse(date));
  assert.deepEqual(at('2026-11-29T00:00:00+05:30'),{phase:'before',units:[6,0,0,0]});
  assert.deepEqual(at('2026-12-04T23:59:59.999+05:30'),{phase:'before',units:[0,0,0,1]});
  assert.deepEqual(at('2026-12-04T18:30:00Z'),{phase:'open',units:[1,0,0,0]});
  assert.deepEqual(at('2026-12-06T00:00:00+05:30'),{phase:'closed',units:[0,0,0,0]});
  assert.equal(at('2027-12-06T00:00:00+05:30').phase,'closed');
  assert.equal(getAnniversaryClock(null).phase,'loading');
  assert.equal(announcementProgress(Date.parse('2026-11-29T00:00:00+05:30')),0);
  assert.equal(announcementProgress(Date.parse('2026-12-02T00:00:00+05:30')),0.5);
  assert.equal(announcementProgress(Date.parse('2026-12-05T00:00:00+05:30')),1);
  const home=fs.readFileSync(path.join(OUT_DIR,'index.html'),'utf8');
  assert.ok(home.includes('Unlock Anniversary Offer') && home.includes('Explore Eligible Services'));
  const verify=fs.readFileSync(path.join(OUT_DIR,'anniversary/verify/index.html'),'utf8');
  assert.ok(verify.includes('Verify a benefit card') && verify.includes('Anniversary card ID'));
});
