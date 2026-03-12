const { chromium } = require('playwright');
(async () => {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    
    await page.goto('http://localhost:8080');

    await page.evaluate(() => {
        const users = { 'user1@test.com': { email: 'user1@test.com', password: 'password', name: 'User One', gender: 'male' } };
        localStorage.setItem('iccham_users', JSON.stringify(users));
        
        document.addEventListener('click', (e) => {
            let chain = [];
            let el = e.target;
            while(el && el !== document) {
                chain.push(el.className || el.tagName);
                el = el.parentNode;
            }
            console.log(`Click parent chain: ${chain.join(' -> ')}`);
        }, true);
    });
    
    await page.fill('#login-email', 'user1@test.com');
    await page.fill('#login-password', 'password');
    await page.click('#login-form button[type="submit"]');
    await page.waitForTimeout(1000); 
    
    console.log("Calling Playwright click on nav btn");
    await page.click('.nav-btn[data-tab="matches"]');
    await page.waitForTimeout(500);
    
    await browser.close();
})();
