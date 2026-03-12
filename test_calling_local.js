const { chromium } = require('playwright');
const path = require('path');

(async () => {
    const browser = await chromium.launch({ headless: true });

    const context1 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const tab1 = await context1.newPage();
    tab1.on('console', msg => console.log('TAB 1:', msg.text()));

    const context2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const tab2 = await context2.newPage();
    tab2.on('console', msg => console.log('TAB 2:', msg.text()));

    try {
        const fileUrl = 'file://' + path.resolve(__dirname, 'index.html');
        // Setup initial user data
        await tab1.goto(fileUrl);
        await tab1.evaluate(() => {
            const users = {
                'userA@test.com': { email: 'userA@test.com', password: 'password', name: 'User A', gender: 'male' },
                'userB@test.com': { email: 'userB@test.com', password: 'password', name: 'User B', gender: 'female' }
            };
            localStorage.setItem('iccham_users', JSON.stringify(users));
        });

        // Tab 1 Login
        await tab1.goto(fileUrl);
        await tab1.fill('#login-email', 'userA@test.com');
        await tab1.fill('#login-password', 'password');
        await tab1.click('#login-form button[type="submit"]');
        await tab1.waitForTimeout(500);

        // Tab 2 Login
        await tab2.goto(fileUrl);
        await tab2.fill('#login-email', 'userB@test.com');
        await tab2.fill('#login-password', 'password');
        await tab2.click('#login-form button[type="submit"]');
        await tab2.waitForTimeout(500);

        // Force a match so they can call each other easily
        await tab1.evaluate(() => {
            const matches = {
                'userA@test.com': { 'userB@test.com': 'matched' },
                'userB@test.com': { 'userA@test.com': 'matched' }
            };
            localStorage.setItem('iccham_matches', JSON.stringify(matches));
            renderProfiles();
        });
        
        await tab1.waitForTimeout(500);
        
        // Tab 1 calls Tab 2
        console.log("Tab 1 initiates audio call...");
        await tab1.click('.profile-card button:has-text("Audio Call")');
        
        await tab1.waitForTimeout(500);
        
        // Verify Tab 2 sees "Incoming Call..."
        const tab2IncomingVisible = await tab2.evaluate(() => !document.getElementById('incoming-call-modal').classList.contains('hidden'));
        console.log("Tab 2 incoming call modal visible:", tab2IncomingVisible);

        // Verify Tab 1 sees "Calling..." modal
        const tab1CallingVisible = await tab1.evaluate(() => !document.getElementById('active-call-modal').classList.contains('hidden'));
        console.log("Tab 1 calling modal visible:", tab1CallingVisible);

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
    }
})();
