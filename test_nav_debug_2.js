const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
    // First, modify app.js to add a console.log in the click listener
    let code = fs.readFileSync('app.js', 'utf8');
    code = code.replace(
        `switchTab(btn.dataset.tab);`,
        `console.log("NAV CLICK DETECTED: " + btn.dataset.tab); switchTab(btn.dataset.tab);`
    );
    fs.writeFileSync('app.js', code);
    
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    page.on('console', msg => console.log('PAGE LOG:', msg.text()));

    try {
        await page.goto('http://localhost:8080');
        await page.evaluate(() => {
            const users = { 'user1@test.com': { email: 'user1@test.com', password: 'password', name: 'User One', gender: 'male' } };
            localStorage.setItem('iccham_users', JSON.stringify(users));
        });
        
        await page.fill('#login-email', 'user1@test.com');
        await page.fill('#login-password', 'password');
        await page.click('#login-form button[type="submit"]');
        await page.waitForTimeout(1000); 
        
        console.log("Clicking Matches nav button directly via Playwright Locator:");
        await page.click('.nav-btn[data-tab="matches"]');
        
        await page.waitForTimeout(500);

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
        
        // Revert app.js
        code = code.replace(
            `console.log("NAV CLICK DETECTED: " + btn.dataset.tab); switchTab(btn.dataset.tab);`,
            `switchTab(btn.dataset.tab);`
        );
        fs.writeFileSync('app.js', code);
    }
})();
