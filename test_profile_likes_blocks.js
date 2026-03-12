const { chromium } = require('playwright');
(async () => {
    const browser = await chromium.launch({ headless: true });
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
        
        // Assert initial state of Aisha's Like button
        const likeCountBefore = await page.evaluate(() => {
            const btn = document.querySelector('.profile-card button[onclick*="handleLike(\'1\')"] .badge');
            return btn ? btn.textContent : 'none';
        });
        console.log("Aisha Like Count Initial:", likeCountBefore);

        // Click Like
        await page.click('.profile-card button[onclick*="handleLike(\'1\')"]');
        await page.waitForTimeout(500);

        // Assert Like state updated
        const likeCountAfter = await page.evaluate(() => {
            const btn = document.querySelector('.profile-card button[onclick*="handleLike(\'1\')"] .badge');
            return btn ? btn.textContent : 'none';
        });
        console.log("Aisha Like Count After clicking Like:", likeCountAfter);

        // Count profiles visible on dashboard
        const profileCardsCountBefore = await page.evaluate(() => document.querySelectorAll('.profile-card').length);
        console.log("Total visible profiles initially:", profileCardsCountBefore);

        // Click Block on Priya
        await page.evaluate(() => {
           window.confirm = () => true; // auto-accept confirm prompts
        });
        await page.click('.profile-card button[onclick*="handleBlock(\'3\', \'Priya\')"]');
        await page.waitForTimeout(500);

        // Assert Priya is removed from dashboard
        const profileCardsCountAfter = await page.evaluate(() => document.querySelectorAll('.profile-card').length);
        console.log("Total visible profiles after Blocking Priya:", profileCardsCountAfter);

    } catch (e) {
        console.error("Test error:", e);
    } finally {
        await browser.close();
    }
})();
