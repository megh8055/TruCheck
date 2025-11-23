const API_BASE = 'http://localhost:3000/api';

// Set up hourly breach monitoring for premium users
chrome.runtime.onInstalled.addListener(() => {
    console.log("TruCheck: Extension installed, setting up breach monitoring...");

    // Create hourly alarm for breach checking
    chrome.alarms.create('breach-check', {
        delayInMinutes: 1, // First check after 1 minute
        periodInMinutes: 60 // Then every hour
    });
});

// Listen for alarm
chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'breach-check') {
        performBreachCheck();
    }
});

async function performBreachCheck() {
    try {
        // Get current user email from storage
        const result = await chrome.storage.local.get(['trucheck_user_email']);
        const userEmail = result.trucheck_user_email || localStorage.getItem('trucheck_user_email');

        if (!userEmail) {
            console.log("TruCheck: No logged in user, skipping breach check");
            return;
        }

        // Get user profile
        const userRes = await fetch(`${API_BASE}/user/${userEmail}`);
        const userData = await userRes.json();

        if (userData.error || userData.subscription_status !== 'active') {
            console.log("TruCheck: User not premium, skipping breach check");
            return;
        }

        console.log(`TruCheck: Performing breach check for ${userEmail}...`);

        // Scan all monitored emails
        const scanRes = await fetch(`${API_BASE}/scan-all`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userEmail })
        });

        const scanData = await scanRes.json();

        if (scanData.success && scanData.results) {
            // Check for new breaches
            const breachedEmails = scanData.results.filter(r => r.status === 'breached');

            if (breachedEmails.length > 0) {
                // Show notification for each breached email
                breachedEmails.forEach(breach => {
                    chrome.notifications.create({
                        type: 'basic',
                        iconUrl: 'TruCheck.jpg',
                        title: '⚠️ TruCheck: Data Breach Detected!',
                        message: `${breach.email} found in ${breach.count} data breach${breach.count > 1 ? 'es' : ''}. Check dashboard for details.`,
                        priority: 2
                    });
                });

                console.log(`TruCheck: Found ${breachedEmails.length} breached email(s)`);
            } else {
                console.log("TruCheck: All monitored emails are safe");
            }
        }

    } catch (error) {
        console.error("TruCheck: Breach check failed:", error);
    }
}

// Listen for messages from content script or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "CHECK_BREACHES") {
        performBreachCheck();
        sendResponse({ success: true });
    }
});

// Test notification on extension install (can be removed in production)
chrome.runtime.onInstalled.addListener(() => {
    setTimeout(() => {
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'TruCheck.jpg',
            title: '🛡️ TruCheck Activated',
            message: 'Your anti-phishing protection is now active. Stay safe online!',
            priority: 1
        });
    }, 2000);
});
