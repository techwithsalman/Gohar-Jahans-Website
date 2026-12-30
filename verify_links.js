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

htmlFiles.forEach(file => {
  const content = fs.readFileSync(file, 'utf8');
  const fileDir = path.dirname(file);
  const relFile = path.relative(rootDir, file);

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
    const resolvedPath = path.resolve(fileDir, href);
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
  const aMatches = [...content.matchAll(/<a[^>]+href=["']([^"'#]+)["']/g)];
  aMatches.forEach(m => {
    const href = m[1];
    if (href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;
    const cleanHref = href.split('#')[0].split('?')[0];
    if (!cleanHref) return;
    const resolvedPath = path.resolve(fileDir, cleanHref);
    if (!fs.existsSync(resolvedPath)) {
      console.error(`[BROKEN LINK] in ${relFile}: ${href} (resolved to ${resolvedPath})`);
      errorsFound++;
    }
  });
});

if (errorsFound === 0) {
  console.log(`Verified ${htmlFiles.length} pages and their local assets and navigation links.`);
} else {
  console.error(`❌ Found ${errorsFound} issues.`);
  process.exitCode = 1;
}
