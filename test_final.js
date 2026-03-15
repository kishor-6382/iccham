const { chromium } = require('playwright');

(async () => {
    const browser = await chromium.launch({ headless: true });
    
    const context1 = await browser.newContext();
    const page1 = await context1.newPage();
    page1.on('console', msg => console.log('Mobile 1 Console:', msg.text()));
    page1.on('pageerror', error => console.log(`Mobile 1 Error: ${error}`));
    
    const context2 = await browser.newContext();
    const page2 = await context2.newPage();
    page2.on('console', msg => console.log('Mobile 2 Console:', msg.text()));
    page2.on('pageerror', error => console.log(`Mobile 2 Error: ${error}`));
    
    console.log("Opening App on Mobile 1...");
    await page1.goto('http://localhost:3000');
    
    console.log("Opening App on Mobile 2...");
    await page2.goto('http://localhost:3000');
    
    console.log("Waiting for splash animations to finish...");
    await page1.waitForTimeout(4000);
    await page2.waitForTimeout(4000);
    
    console.log("Mobile 1: Signing up user...");
    await page1.evaluate(() => {
        document.getElementById('to-signup').click();
        document.getElementById('signup-email').value = 'user1@example.com';
        document.getElementById('signup-password').value = 'password123';
        document.getElementById('signup-form').dispatchEvent(new Event('submit'));
    });
    
    // Give Firebase Auth time to create account and onAuthStateChanged to fire
    await page1.waitForTimeout(3000); 
    
    console.log("Mobile 1: Creating profile...");
    await page1.evaluate(() => {
        document.getElementById('profile-name').value = 'MobileOne User';
        document.getElementById('profile-age').value = '25';
        document.getElementById('profile-gender').value = 'male';
        
        let loc = document.getElementById('profile-location');
        if(loc) loc.value = 'New York';
        
        let bio = document.getElementById('profile-bio');
        if(bio) bio.value = 'Hello world';

        document.getElementById('profile-form').dispatchEvent(new Event('submit'));
    });
    
    await page1.waitForTimeout(3000); 
    
    console.log("Checking Mobile 2's DB...");
    const users2 = await page2.evaluate(() => localStorage.getItem('iccham_users'));
    console.log("Mobile 2 Users DB: ", users2);
    
    console.log("Mobile 2: Signing up...");
    await page2.evaluate(() => {
        document.getElementById('to-signup').click();
        document.getElementById('signup-email').value = 'user2@example.com';
        document.getElementById('signup-password').value = 'password123';
        document.getElementById('signup-form').dispatchEvent(new Event('submit'));
    });
    
    // Give Firebase Auth time to create account and onAuthStateChanged to fire
    await page2.waitForTimeout(3000);
    
    console.log("Mobile 2: Creating profile...");
    await page2.evaluate(() => {
        document.getElementById('profile-name').value = 'MobileTwo User';
        document.getElementById('profile-age').value = '22';
        document.getElementById('profile-gender').value = 'female';
        
        let loc = document.getElementById('profile-location');
        if(loc) loc.value = 'London';
        
        document.getElementById('profile-form').dispatchEvent(new Event('submit'));
    });
    
    // Give Firestore sync time
    await page2.waitForTimeout(3000);
    
    console.log("Checking Mobile 1's DB...");
    const users1 = await page1.evaluate(() => localStorage.getItem('iccham_users'));
    console.log("Mobile 1 Users DB:", users1);

    await browser.close();
})();
