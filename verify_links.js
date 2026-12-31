const fs = require('fs');
const path = require('path');

const rootDir = __dirname;
const pagesDir = path.join(rootDir, 'pages');

const htmlFiles = [
  path.join(rootDir, 'index.html'),
  ...fs.readdirSync(pagesDir).filter(f => f.endsWith('.html')).map(f => path.join(pagesDir, f))
];

console.log(`Checking ${htmlFiles.length} HTML files...`);

let errorsFound = 0;
const linkedPages = new Set();

function checkBackgrounds(file, content) {
  for (const [, url] of content.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
    if (/^(?:https?:|data:|\/\/|#)/i.test(url)) continue;
    if (!fs.existsSync(path.resolve(path.dirname(file), url.split(/[?#]/)[0]))) {
      console.error(`[BROKEN BACKGROUND] in ${path.relative(rootDir, file)}: ${url}`);
      errorsFound++;
    }
  }
}

htmlFiles.forEach(file => {
  const content = fs.readFileSync(file, 'utf8');
  const fileDir = path.dirname(file);
  const relFile = path.relative(rootDir, file);
  checkBackgrounds(file, content);

  // Check <img> src
  const imgMatches = [...content.matchAll(/<img[^>]+src=["']([^"']+)["']/g)];
  imgMatches.forEach(m => {
    const src = m[1];
    if (src.startsWith('http') || src.startsWith('data:')) return;
    const resolvedPath = path.resolve(fileDir, src.split(/[?#]/)[0]);
    if (!fs.existsSync(resolvedPath)) {
      console.error(`[BROKEN IMG] in ${relFile}: ${src} (resolved to ${resolvedPath})`);
      errorsFound++;
    }
  });

  // Check <link> href (css)
  const linkMatches = [...content.matchAll(/<link[^>]+href=["']([^"']+)["']/g)];
  linkMatches.forEach(m => {
    const href = m[1];
    if (href.startsWith('http') || href.startsWith('//') || href.includes('fonts.googleapis.com')) return;
    const resolvedPath = path.resolve(fileDir, href.split(/[?#]/)[0]);
    if (!fs.existsSync(resolvedPath)) {
      console.error(`[BROKEN CSS] in ${relFile}: ${href} (resolved to ${resolvedPath})`);
      errorsFound++;
    }
  });

  // Check <script> src
  const scriptMatches = [...content.matchAll(/<script[^>]+src=["']([^"']+)["']/g)];
  scriptMatches.forEach(m => {
    const src = m[1];
    if (src.startsWith('http') || src.startsWith('//')) return;
    const resolvedPath = path.resolve(fileDir, src.split(/[?#]/)[0]);
    if (!fs.existsSync(resolvedPath)) {
      console.error(`[BROKEN SCRIPT] in ${relFile}: ${src} (resolved to ${resolvedPath})`);
      errorsFound++;
    }
  });

  // Check internal <a> links
  const aMatches = [...content.matchAll(/<a\b[^>]+href=["']([^"']+)["']/g)];
  aMatches.forEach(m => {
    const href = m[1];
    if (href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;
    const [target, hash] = href.split('#');
    const cleanHref = target.split('?')[0];
    const resolvedPath = cleanHref ? path.resolve(fileDir, cleanHref) : file;
    if (!fs.existsSync(resolvedPath)) {
      console.error(`[BROKEN LINK] in ${relFile}: ${href} (resolved to ${resolvedPath})`);
      errorsFound++;
      return;
    }
    if (resolvedPath !== file) linkedPages.add(resolvedPath);
    if (hash) {
      const page = resolvedPath === file ? content : fs.readFileSync(resolvedPath, 'utf8');
      if (![...page.matchAll(/\bid=["']([^"']+)["']/g)].some(match => match[1] === hash)) {
        console.error(`[BROKEN ANCHOR] in ${relFile}: ${href}`);
        errorsFound++;
      }
    }
  });
});

for (const name of fs.readdirSync(path.join(rootDir, 'css'))) {
  if (!name.endsWith('.css')) continue;
  const file = path.join(rootDir, 'css', name);
  checkBackgrounds(file, fs.readFileSync(file, 'utf8'));
}
for (const file of htmlFiles) {
  if (linkedPages.has(file)) continue;
  console.error(`[UNLINKED PAGE] ${path.relative(rootDir, file)}`);
  errorsFound++;
}

if (errorsFound === 0) {
  console.log(`Verified ${htmlFiles.length} pages and their local assets and navigation links.`);
} else {
  console.error(`❌ Found ${errorsFound} issues.`);
  process.exitCode = 1;
}
