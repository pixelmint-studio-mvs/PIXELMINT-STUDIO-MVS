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
