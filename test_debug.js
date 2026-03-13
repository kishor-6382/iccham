const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    
    // Page A
    const pageA = await context.newPage();
    pageA.on('console', msg => console.log('PAGE A LOG:', msg.text()));
    await pageA.goto('http://localhost:3000');
    
    console.log("\n--- TRIGGERING SYNC ---");
    await pageA.evaluate(() => {
        syncDbSetItem('iccham_users', JSON.stringify({ 'debug@test.com': { email: 'debug@test.com', name: 'debug' } }));
    });
    
    // Wait for emit to go A -> Server
    await pageA.waitForTimeout(2000); 
    
    // NOW OPen Page B (Simulating a user logging in from a second phone)
    const pageB = await context.newPage();
    pageB.on('console', msg => console.log('PAGE B LOG:', msg.text()));
    await pageB.goto('http://localhost:3000');
    
    // The server should instantly send db_init to pageB
    await pageB.waitForTimeout(2000); 
    
    const usersB = await pageB.evaluate(() => localStorage.getItem('iccham_users'));
    console.log("\n--- PAGE B RESULT ---");
    console.log(usersB);
    
    await browser.close();
})();
