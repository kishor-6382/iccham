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
        
        console.log("Checking if switchTab is available in global scope");
        const hasSwitchTab = await page.evaluate(() => typeof window.switchTab === 'function');
        console.log("hasSwitchTab:", hasSwitchTab);

        console.log("Directly calling switchTab('messages') in page.evaluate");
        await page.evaluate(() => {
            console.log("Inside evaluate:");
            try {
                switchTab('messages');
                console.log("Called switchTab successfully.");
            } catch(e) {
                console.error("Error calling switchTab:", e);
            }
        });

        await page.waitForTimeout(500);

        console.log("Messages Tab View status:", await page.evaluate(() => !document.getElementById('messages-container').classList.contains('hidden')));
        
        console.log("Simulating click on Nav Links element...");
        await page.evaluate(() => {
            console.log("Clicking in evaluate using button click method:");
            document.querySelector('.nav-btn[data-tab="matches"]').click();
        });

        await page.waitForTimeout(500);

        console.log("Matches Tab View status:", await page.evaluate(() => !document.getElementById('matches-container').classList.contains('hidden')));

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
    }
})();
