const { chromium } = require('playwright');
const { spawn } = require('child_process');

(async () => {
    const server = spawn('python3', ['-m', 'http.server', '8080']);
    await new Promise(r => setTimeout(r, 1000));

    const browser = await chromium.launch({ headless: true });

    // Open two pages in the SAME context (simulating 2 normal tabs)
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const tab1 = await context.newPage();
    tab1.on('console', msg => console.log('TAB 1:', msg.text()));

    const tab2 = await context.newPage();
    tab2.on('console', msg => console.log('TAB 2:', msg.text()));

    try {
        const url = 'http://localhost:8080';
        
        await tab1.goto(url);
        await tab1.evaluate(() => {
            const users = {
                'userA@test.com': { email: 'userA@test.com', password: 'password', name: 'User A', gender: 'male' },
                'userB@test.com': { email: 'userB@test.com', password: 'password', name: 'User B', gender: 'female' }
            };
            localStorage.setItem('iccham_users', JSON.stringify(users));
        });

        // Tab 1 Login
        await tab1.goto(url);
        await tab1.fill('#login-email', 'userA@test.com');
        await tab1.fill('#login-password', 'password');
        await tab1.click('#login-form button[type="submit"]');
        await tab1.waitForTimeout(500);

        // Tab 2 Login (Warning: this overwrites iccham_current_user in localStorage)
        await tab2.goto(url);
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
        // Wait, does Tab 1's UI still work if we overwrote localStorage user? 
        // App.js memory variable currentUser is still User A in Tab 1!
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
        server.kill();
    }
})();
