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
    
    console.log("Both pages loaded. Waiting for socket connections...");
    await pageA.waitForTimeout(2000); // Give time for sockets to init
    
    console.log("Triggering signup on Page A (user123@test.com)...");
    await pageA.evaluate(() => {
        document.getElementById('to-signup').click();
        document.getElementById('signup-email').value = 'user123@test.com';
        document.getElementById('signup-password').value = 'password123';
        document.getElementById('signup-form').dispatchEvent(new Event('submit'));
    });
    
    // Wait for emit to go A -> Server -> B
    await pageA.waitForTimeout(1000);
    
    // Check Page B's localStorage to see if it received the user
    console.log("Checking Page B's local storage for user123@test.com:");
    const usersB = await pageB.evaluate(() => {
        return localStorage.getItem('iccham_users');
    });
    
    console.log(usersB);
    
    await browser.close();
})();
