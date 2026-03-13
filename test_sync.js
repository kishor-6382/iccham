const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch();
    
    // Page A
    const contextA = await browser.newContext();
    const pageA = await contextA.newPage();
    await pageA.goto('http://localhost:3000');
    
    // Page B
    const contextB = await browser.newContext();
    const pageB = await contextB.newPage();
    await pageB.goto('http://localhost:3000');
    
    // Trigger sync on Page A
    await pageA.evaluate(() => {
        syncDbSetItem('iccham_users', JSON.stringify({ 'test@test.com': { email: 'test@test.com' } }));
    });
    
    // Wait for emit to go A -> Server -> B
    await pageA.waitForTimeout(1000);
    
    // Check Page B
    const usersB = await pageB.evaluate(() => {
        return localStorage.getItem('iccham_users');
    });
    
    console.log("Users on Page B:", usersB);
    
    await browser.close();
})();
