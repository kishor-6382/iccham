const { chromium } = require('playwright');
(async () => {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto('http://localhost:8080');
    console.log("Number of .nav-links elements:", await page.evaluate(() => document.querySelectorAll('.nav-links').length));
    console.log("First .nav-links outerHTML:", await page.evaluate(() => {
        const el = document.querySelector('.nav-links');
        return el ? el.outerHTML : 'NULL';
    }));
    await browser.close();
})();
