const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({args: ['--no-sandbox', '--disable-setuid-sandbox']});
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(30000);

  const routes = ['/', '/register', '/dashboard'];
  const results = [];

  for (const route of routes) {
    const url = `http://localhost:4200${route}`;
    const record = { route, url, svgRequested: false, svgStatus: null, imgElements: [] };

    const requests = [];
    page.on('requestfinished', (req) => {
      try {
        const r = req;
        const url = r.url();
        if (url.includes('/assets/logo-accident.svg')) {
          requests.push({ url, type: r.resourceType() });
        }
      } catch (e) {}
    });

    const responses = {};
    page.on('response', async (res) => {
      try {
        const url = res.url();
        if (url.includes('/assets/logo-accident.svg')) {
          record.svgRequested = true;
          record.svgStatus = res.status();
          try {
            const text = await res.text();
            record.svgTextSnippet = text.slice(0, 800);
          } catch (e) {
            record.svgTextSnippet = '<unable to read response body>';
          }
        }
      } catch (e) {}
    });

    try {
      await page.goto(url, { waitUntil: 'networkidle2' });
    } catch (e) {
      record.error = `Navigation error: ${String(e)}`;
    }

    // Evaluate the DOM for images with .app-logo
    try {
      const imgs = await page.evaluate(() => {
        const list = [];
        const nodes = Array.from(document.querySelectorAll('img.app-logo'));
        for (const n of nodes) {
          const rect = n.getBoundingClientRect();
          const style = window.getComputedStyle(n);
          list.push({ src: n.getAttribute('src'), naturalWidth: n.naturalWidth, naturalHeight: n.naturalHeight, width: rect.width, height: rect.height, display: style.display, visibility: style.visibility, opacity: style.opacity });
        }
        return list;
      });
      record.imgElements = imgs;

      // also check if there's any inline <img src="/assets/logo-accident.svg"> in markup
      const markupContains = await page.content();
      record.containsImgMarkup = markupContains.includes('/assets/logo-accident.svg');
      record.domSnippet = markupContains.slice(0, 2000);
    } catch (e) {
      record.domEvalError = String(e);
    }

    results.push(record);

    // remove listeners to avoid duplication in next iteration
    page.removeAllListeners('requestfinished');
    page.removeAllListeners('response');
  }

  console.log(JSON.stringify(results, null, 2));
  await browser.close();
})();
