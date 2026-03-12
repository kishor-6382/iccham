const { chromium } = require('playwright');
(async () => {
    const browser = await chromium.launch({ headless: true });
    // Set desktop viewport so .nav-links is visible
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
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

        console.log("Messages Tab View status:", await page.evaluate(() => !document.getElementById('messages-container').classList.contains('hidden')));
        console.log("Matches Tab View status:", await page.evaluate(() => !document.getElementById('matches-container').classList.contains('hidden')));
        console.log("Browse Tab View status:", await page.evaluate(() => !document.getElementById('browse-container').classList.contains('hidden')));

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
    }
})();
