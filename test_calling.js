const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });

    // Open Tab 1 (User A)
    const context1 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const tab1 = await context1.newPage();
    tab1.on('console', msg => console.log('TAB 1:', msg.text()));

    // Open Tab 2 (User B)
    const context2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const tab2 = await context2.newPage();
    tab2.on('console', msg => console.log('TAB 2:', msg.text()));

    try {
        // Setup initial user data
        await tab1.goto('http://localhost:8080');
        await tab1.evaluate(() => {
            const users = {
                'userA@test.com': { email: 'userA@test.com', password: 'password', name: 'User A', gender: 'male' },
                'userB@test.com': { email: 'userB@test.com', password: 'password', name: 'User B', gender: 'female' }
            };
            localStorage.setItem('iccham_users', JSON.stringify(users));
        });

        // Tab 1 Login
        await tab1.goto('http://localhost:8080');
        await tab1.fill('#login-email', 'userA@test.com');
        await tab1.fill('#login-password', 'password');
        await tab1.click('#login-form button[type="submit"]');
        await tab1.waitForTimeout(500);

        // Tab 2 Login
        await tab2.goto('http://localhost:8080');
        await tab2.fill('#login-email', 'userB@test.com');
        await tab2.fill('#login-password', 'password');
        await tab2.click('#login-form button[type="submit"]');
        await tab2.waitForTimeout(500);

        // Force a match so they can call each other easily via the Messages tab
        await tab1.evaluate(() => {
            const matches = {
                'userA@test.com': { 'userB@test.com': 'matched' },
                'userB@test.com': { 'userA@test.com': 'matched' }
            };
            localStorage.setItem('iccham_matches', JSON.stringify(matches));
            renderMatchesTab();
        });
        
        // Tab 1 calls Tab 2
        console.log("Tab 1 initiates audio call...");
        await tab1.click('button:has-text("Matches")');
        await tab1.waitForTimeout(200);
        await tab1.click('.profile-card button:has-text("Audio Call")');
        
        await tab1.waitForTimeout(500);
        
        // Verify Tab 2 sees "Incoming Call..."
        const tab2IncomingVisible = await tab2.evaluate(() => !document.getElementById('incoming-call-modal').classList.contains('hidden'));
        console.log("Tab 2 incoming call modal visible:", tab2IncomingVisible);

        // Verify Tab 1 sees "Calling..." modal
        const tab1CallingVisible = await tab1.evaluate(() => !document.getElementById('active-call-modal').classList.contains('hidden'));
        console.log("Tab 1 calling modal visible:", tab1CallingVisible);

        // Tab 2 Accepts call
        console.log("Tab 2 accepts call...");
        await tab2.click('#incoming-call-modal button:has(.fa-phone)');
        await tab2.waitForTimeout(500);

        // Verify Tab 2 is in Active Call
        const tab2ActiveVisible = await tab2.evaluate(() => !document.getElementById('active-call-modal').classList.contains('hidden'));
        console.log("Tab 2 active call modal visible:", tab2ActiveVisible);
        
        // Verify Tab 1 timer started
        const tab1Timer = await tab1.evaluate(() => document.getElementById('active-call-timer').innerText);
        console.log("Tab 1 active timer string:", tab1Timer);

        // Tab 1 ends call
        console.log("Tab 1 ends call...");
        await tab1.click('#active-call-modal button');
        await tab1.waitForTimeout(500);

        // Verify Modals closed
        const tab1Closed = await tab1.evaluate(() => document.getElementById('active-call-modal').classList.contains('hidden'));
        const tab2Closed = await tab2.evaluate(() => document.getElementById('active-call-modal').classList.contains('hidden'));
        console.log("Tab 1 call ended successfully:", tab1Closed);
        console.log("Tab 2 call ended successfully:", tab2Closed);

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
    }
})();
