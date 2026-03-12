const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
    // Add console.log inside init to see what querySelector returns
    let code = fs.readFileSync('app.js', 'utf8');
    code = code.replace(
        `document.querySelector('.nav-links')?.addEventListener('click', (e) => {`,
        `console.log("NAV LINKS ELEMENT IS:", document.querySelector('.nav-links') ? 'FOUND' : 'NULL');\ndocument.querySelector('.nav-links')?.addEventListener('click', (e) => {`
    );
    fs.writeFileSync('app.js', code);
    
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    page.on('console', msg => console.log('PAGE LOG:', msg.text()));

    try {
        await page.goto('http://localhost:8080');
        await page.waitForTimeout(500); 

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
        
        // Revert app.js
        code = code.replace(
            `console.log("NAV LINKS ELEMENT IS:", document.querySelector('.nav-links') ? 'FOUND' : 'NULL');\ndocument.querySelector('.nav-links')?.addEventListener('click', (e) => {`,
            `document.querySelector('.nav-links')?.addEventListener('click', (e) => {`
        );
        fs.writeFileSync('app.js', code);
    }
})();
