const { chromium } = require('playwright');
(async () => {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

    // Expose a function to collect uncaught promise rejections
    await page.exposeFunction('logError', msg => console.log('BROWSER UNCAUGHT:', msg));
    await page.addInitScript(() => {
        window.addEventListener('error', e => window.logError(e.message));
        window.addEventListener('unhandledrejection', e => window.logError(e.reason));
    });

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

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
    }
})();
