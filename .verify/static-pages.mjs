import fs from 'node:fs';

const results = [];
function check(name, ok) {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
}

const index = fs.readFileSync('public/index.html', 'utf8');
const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf8'));
const sw = fs.readFileSync('public/sw.js', 'utf8');
const workflowPath = '.github/workflows/pages.yml';
const workflow = fs.existsSync(workflowPath) ? fs.readFileSync(workflowPath, 'utf8') : '';

check('GitHub Pages workflow deploys public/', /actions\/deploy-pages@v\d+/.test(workflow) && /path:\s*public/.test(workflow));
check('Jekyll processing is disabled', fs.existsSync('public/.nojekyll'));
check('HTML assets are relative to the project path', !/(?:href|src)="\/(?:favicon|manifest)/.test(index));
check('Service Worker registration is relative to the project path', index.includes("navigator.serviceWorker.register('./sw.js')"));
check('Manifest start URL and scope are relative', manifest.start_url === './' && manifest.scope === './');
check('Manifest icon is relative', manifest.icons.every((icon) => icon.src === './favicon.png'));
check('Notification opens the project scope', sw.includes('clients.openWindow(self.registration.scope)'));
check('Notification icons use the project scope', sw.includes("new URL('./favicon.png', self.registration.scope).href"));
check('Notification only focuses pages in the project scope', sw.includes('client.url.startsWith(self.registration.scope)'));
check('GitHub Pages loads the API configuration', fs.existsSync('public/config.js') && index.includes('<script src="./config.js"></script>'));
check('Device and push requests use the configured API', index.includes("fetch(API_BASE + '/devices'") && index.includes('window.fetch(API_BASE + path') && index.includes("window.fetch(API_BASE + '/push/key'"));
check('Cloudflare API is configured', fs.existsSync('wrangler.toml') && fs.readFileSync('public/config.js', 'utf8').includes('https://find-dkc-eok.pages.dev') && !fs.existsSync('worker.js') && !fs.existsSync('public/_headers'));
check('Netlify deployment files are removed', !fs.existsSync('netlify.toml') && !fs.existsSync('netlify') && !fs.readFileSync('package.json', 'utf8').includes('@netlify/'));
check('Page version identifies the migrated release', index.includes('<span class="version" id="page-version">v2.0.1</span>'));

const failed = results.filter((result) => !result.ok);
console.log(`\n== ${results.length - failed.length}/${results.length} 项通过 ==`);
process.exitCode = failed.length ? 1 : 0;
