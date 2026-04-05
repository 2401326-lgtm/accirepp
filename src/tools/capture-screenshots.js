const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  const browser = await puppeteer.launch({args: ['--no-sandbox', '--disable-setuid-sandbox']});
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(30000);

  const routes = [
    { path: '/', name: 'home' },
    { path: '/register', name: 'register' },
    { path: '/dashboard', name: 'dashboard' }
  ];

  const outDir = 'src/assets/screenshots';
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  for (const r of routes) {
    const url = `http://localhost:4200${r.path}`;
    try {
      console.log(`Loading ${url}`);
      await page.goto(url, { waitUntil: 'networkidle2' });
      const file = `${outDir}/${r.name}.png`;
      await page.screenshot({ path: file, fullPage: true });
      console.log(`Saved screenshot: ${file}`);
    } catch (e) {
      console.error(`Error capturing ${r.path}:`, e && e.message ? e.message : String(e));
    }
  }

  await browser.close();
})();
