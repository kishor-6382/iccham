const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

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
        
        console.log("Clicking Messages tab...");
        await page.click('.nav-btn[data-tab="messages"]');
        await page.waitForTimeout(500);

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
    }
})();
