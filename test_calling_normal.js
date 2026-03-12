const { chromium } = require('playwright');
const { spawn } = require('child_process');

(async () => {
    const server = spawn('python3', ['-m', 'http.server', '8080']);
    await new Promise(r => setTimeout(r, 1000));

    const browser = await chromium.launch({ headless: true });
    // Use the exact same context for both tabs to share localStorage
    const context = await browser.newContext();
    
    const tab1 = await context.newPage();
    const tab2 = await context.newPage();

    tab1.on('console', msg => console.log('TAB 1:', msg.text()));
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
            const matches = {
                'userA@test.com': { 'userB@test.com': 'matched' },
                'userB@test.com': { 'userA@test.com': 'matched' }
            };
            localStorage.setItem('iccham_matches', JSON.stringify(matches));
        });

        // Tab 1 Login as User A
        await tab1.goto(url);
        await tab1.fill('#login-email', 'userA@test.com');
        await tab1.fill('#login-password', 'password');
        await tab1.click('#login-form button[type="submit"]');
        await tab1.waitForTimeout(500);

        // Tab 2 Login as User B
        await tab2.goto(url);
        await tab2.waitForTimeout(500);
        
        // Tab 2 might auto-login as User A because localStorage has iccham_current_user = User A
        await tab2.evaluate(() => {
            // Force logout
            localStorage.removeItem('iccham_current_user');
            location.reload();
        });
        await tab2.waitForTimeout(500);

        await tab2.fill('#login-email', 'userB@test.com');
        await tab2.fill('#login-password', 'password');
        await tab2.click('#login-form button[type="submit"]');
        await tab2.waitForTimeout(500);
        
        // Tab 1 calls Tab 2
        console.log("Tab 1 initiates audio call...");
        await tab1.evaluate(() => {
            // Find User B's profile
            const profileCards = Array.from(document.querySelectorAll('.profile-card'));
            const userBCard = profileCards.find(card => card.innerText.includes('User B'));
            if(userBCard) {
                const btn = Array.from(userBCard.querySelectorAll('button')).find(b => b.innerText.includes('Audio Call'));
                if(btn) btn.click();
            }
        });
        
        await tab1.waitForTimeout(1000);
        
        // Verify Tab 2 sees "Incoming Call..."
        const tab2IncomingVisible = await tab2.evaluate(() => !document.getElementById('incoming-call-modal').classList.contains('hidden'));
        console.log("Tab 2 incoming call modal visible:", tab2IncomingVisible);

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
        server.kill();
    }
})();
