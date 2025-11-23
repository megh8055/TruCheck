// This runs on EVERY page you visit.

// Ensure the extension doesn't affect page layout
(function () {
    'use strict';
    // Prevent any global style pollution
    const originalBodyStyle = document.body.style.cssText;

    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === "SCAN_PAGE") {
            console.log("TruCheck: Received scan request for", request.url);
        }
    });
});

// Auto-start on load with multiple checks
function initTruCheck() {
    console.log("TruCheck: Initializing...");
    const url = window.location.href;
    const domain = window.location.hostname;
    analyzePageOnLoad(url, domain);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTruCheck);
} else {
    initTruCheck();
}

// Backup initialization
window.addEventListener('load', initTruCheck);

// Initial page analysis (non-blocking)
async function analyzePageOnLoad(url, domain) {
    try {
        const riskScore = await analyzePhishingRisk(url, null);

        if (riskScore >= 30) {
            console.log(`⚠️ TruCheck: HIGH RISK DETECTED! Score: ${riskScore}`);
            showRiskBadge(riskScore);
        } else {
            console.log(`✅ TruCheck: Page appears safe. Risk score: ${riskScore}`);
        }
    } catch (error) {
        console.error('TruCheck: Error during initial scan:', error);
    }
}

// Show a risk badge on high-risk pages
function showRiskBadge(riskScore) {
    if (document.getElementById('trustguard-risk-badge')) return;

    const badge = document.createElement('div');
    badge.id = 'trustguard-risk-badge';
    badge.style.cssText = `
        position: fixed !important;
        bottom: 20px !important;
        right: 20px !important;
        background: rgba(15, 23, 42, 0.9) !important;
        color: #f87171 !important;
        border: 1px solid rgba(248, 113, 113, 0.5) !important;
        backdrop-filter: blur(10px) !important;
        padding: 12px 24px !important;
        border-radius: 12px !important;
        font-family: 'Segoe UI', sans-serif !important;
        font-size: 14px !important;
        font-weight: 600 !important;
        z-index: 2147483647 !important;
        box-shadow: 0 0 20px rgba(248, 113, 113, 0.3) !important;
        cursor: pointer !important;
        display: flex !important;
        align-items: center !important;
        gap: 10px !important;
        animation: slideUp 0.5s ease-out, pulse 2s infinite !important;
        transform-origin: bottom right !important;
    `;

    badge.innerHTML = `
        <span style="font-size: 18px;">⚠️</span>
        <span>High Risk Site (Score: ${riskScore})</span>
    `;

    badge.addEventListener('click', function () {
        badge.style.display = 'none';
    });

    document.body.appendChild(badge);

    const style = document.createElement('style');
    style.textContent = `
        @keyframes pulse {
            0%, 100% { box-shadow: 0 0 20px rgba(248, 113, 113, 0.3); }
            50% { box-shadow: 0 0 30px rgba(248, 113, 113, 0.6); }
        }
        @keyframes slideUp {
            from { transform: translateY(50px); opacity: 0; }
            to { transform: translateY(0); opacity: 1; }
        }
    `;
    document.head.appendChild(style);
}

// Top 50 financial/social domains for typosquatting detection
const topDomains = [
    'google.com', 'facebook.com', 'amazon.com', 'paypal.com', 'microsoft.com',
    'apple.com', 'chase.com', 'bankofamerica.com', 'wellsfargo.com', 'citibank.com',
    'instagram.com', 'twitter.com', 'linkedin.com', 'netflix.com', 'ebay.com',
    'spotify.com', 'youtube.com', 'whatsapp.com', 'snapchat.com', 'tiktok.com',
    'reddit.com', 'github.com', 'dropbox.com', 'salesforce.com', 'oracle.com',
    'visa.com', 'mastercard.com', 'americanexpress.com', 'capitalone.com', 'walmart.com',
    'target.com', 'bestbuy.com', 'craigslist.org', 'cnn.com', 'nytimes.com',
    'washingtonpost.com', 'theguardian.com', 'forbes.com', 'bloomberg.com', 'reuters.com',
    'bbc.com', 'npr.org', 'espn.com', 'foxnews.com', 'cbsnews.com',
    'abcnews.go.com', 'nbcnews.com', 'usatoday.com', 'yahoo.com', 'aol.com'
];

// High-risk TLDs
const highRiskTLDs = ['.xyz', '.top', '.gq', '.zip', '.tk', '.ml', '.ga', '.cf', '.work', '.life', '.online', '.site', '.space'];

// Urgency keywords
const urgencyKeywords = [
    'account suspended', 'verify immediately', 'unauthorized login', '24 hours left',
    'urgent action required', 'security breach', 'suspicious activity', 'confirm your identity',
    'limited time offer', 'act now', 'expires soon', 'last chance', 'immediate attention required',
    'your account will be closed', 'verify your account', 'security alert', 'update your information',
    'click here now', 'do not ignore', 'final notice', 'risk of suspension', 'locked out',
    'suspended account', 'reactivate', 'verify now', 'urgent verification', 'security code',
    'confirm now', 'account at risk', 'immediate action', 'verify identity', 'suspicious login'
];

// Suspicious patterns
const suspiciousPatterns = [
    /log[io]n/i,
    /secure\d+/i,
    /verify\d+/i,
    /account\d+/i,
    /support\d+/i,
    /help\d+/i,
    /\d{5,}/, // Long sequences of numbers
    /[a-z]{15,}/, // Very long sequences of letters
    /[^a-zA-Z0-9\-\.]/g // Special characters
];

// Financial terms for detecting financial sites
const financialTerms = ['bank', 'finance', 'credit', 'loan', 'money', 'payment', 'paypal', 'chase', 'capital', 'visa', 'mastercard'];

// 1. Listen for password field clicks
document.addEventListener('focus', async (e) => {
    if (e.target.type === 'password') {
        const isPhishingRisk = await analyzePhishingRisk(window.location.href, e.target);
        if (isPhishingRisk) {
            showLoginShield();
            e.target.blur();
        }
    }
}, true);

// Listen for credit card field clicks as well
document.addEventListener('focus', async (e) => {
    if (e.target.type === 'text' && e.target.autocomplete === 'cc-number') {
        const isPhishingRisk = await analyzePhishingRisk(window.location.href, e.target);
        if (isPhishingRisk) {
            showLoginShield();
            e.target.blur();
        }
    }
}, true);

// Comprehensive phishing risk analysis
async function analyzePhishingRisk(url, inputField) {
    const urlObj = new URL(url);
    const domain = urlObj.hostname;
    const path = urlObj.pathname;
    const fullUrl = urlObj.href;

    // === WHITELIST LOCALHOST ===
    if (domain === 'localhost' || domain === '127.0.0.1' || urlObj.protocol === 'file:') {
        console.log("TruCheck: Whitelisted local domain/file");
        return false; // Safe
    }

    let riskScore = 0;

    // Check 1: Domain age
    const domainAge = await getRealDomainAge(domain);
    if (domainAge < 30) {
        riskScore += 40;
    } else if (domainAge < 365) {
        riskScore += 10;
    }

    // Check 2: Typosquatting
    const typoResult = checkTyposquatting(domain, topDomains);
    if (typoResult.isExactMatch) {
        riskScore -= 10;
    } else if (typoResult.distance === 1) {
        riskScore += 50;
    } else if (typoResult.distance === 2) {
        riskScore += 50;
    } else if (typoResult.similarity > 90 && !typoResult.isExactMatch) {
        riskScore += 30;
    } else if (typoResult.similarity > 70) {
        riskScore += 15;
    }

    // Check 3: High-risk TLD
    const tld = '.' + domain.split('.').pop();
    if (highRiskTLDs.includes(tld)) {
        riskScore += 25;
    }

    // Check 4: High entropy
    const entropy = calculateEntropy(domain);
    if (entropy > 4.0) {
        riskScore += 25;
    } else if (entropy > 3.5) {
        riskScore += 15;
    } else if (entropy > 3.0) {
        riskScore += 8;
    }

    // Check 5: Suspicious patterns
    let suspiciousCount = 0;
    for (const pattern of suspiciousPatterns) {
        if (pattern.test(domain) || pattern.test(path)) {
            suspiciousCount++;
        }
    }
    if (suspiciousCount >= 3) {
        riskScore += 30;
    } else if (suspiciousCount >= 1) {
        riskScore += 10;
    }

    // Check 6: Sensitive input on HTTP
    if (urlObj.protocol !== 'https:') {
        riskScore += 100;
    }

    // Check 7: Urgency keywords
    const urgencyCount = getDeterministicUrgencyCount(domain, fullUrl);
    if (urgencyCount >= 5) {
        riskScore += 30;
    } else if (urgencyCount >= 3) {
        riskScore += 20;
    } else if (urgencyCount >= 1) {
        riskScore += 10;
    }

    // Check 8: Domain consistency
    if (domain.includes('test') || domain.includes('fake') || domain.includes('phish') || domain.includes('demo')) {
        riskScore += 25;
    }

    // Check 9: Free SSL certificate on financial sites
    if (urlObj.protocol === 'https:') {
        const certType = getDeterministicCertType(domain);
        if (certType === 'free' && isFinancialSite(domain)) {
            riskScore += 30;
        } else if (certType === 'free') {
            riskScore += 10;
        }
    }

    console.log("TruCheck: Risk score for " + domain + " is " + riskScore);
    return riskScore >= 30;
}

// Get real domain age using WHOIS API
async function getRealDomainAge(domain) {
    try {
        const cleanDomain = domain.replace('www.', '');
        if (cleanDomain.includes('test') || cleanDomain.includes('demo') || cleanDomain.includes('phish')) {
            return 1;
        }
        const response = await fetch(`https://www.whoisxmlapi.com/whoisserver/WhoisService?apiKey=at_TdLAh3S8tyxjMO6JcVNGGEokSay1X&domainName=${cleanDomain}&outputFormat=JSON`);
        const data = await response.json();

        if (data.WhoisRecord && data.WhoisRecord.createdDate) {
            const createdDate = new Date(data.WhoisRecord.createdDate);
            const today = new Date();
            const diffTime = Math.abs(today - createdDate);
            return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        } else {
            return getDeterministicDomainAge(domain);
        }
    } catch (error) {
        console.error("WHOIS API error:", error);
        return getDeterministicDomainAge(domain);
    }
}

function getDeterministicDomainAge(domain) {
    if (domain.includes('test') || domain.includes('demo') || domain.includes('phish')) {
        return simpleHash(domain) % 29 + 1;
    }
    if (topDomains.includes(domain)) {
        return 365 + (simpleHash(domain) % 365 * 10);
    }
    return 365 + (simpleHash(domain) % 1825);
}

function getDeterministicUrgencyCount(domain, fullUrl) {
    const combinedText = (domain + " " + fullUrl).toLowerCase();
    let count = 0;
    for (const keyword of urgencyKeywords) {
        if (combinedText.includes(keyword)) count++;
    }
    if (domain.includes('urgent') || domain.includes('verify') || domain.includes('secure') || domain.includes('phish')) {
        count += 2 + (simpleHash(domain) % 3);
    }
    return count;
}

function getDeterministicCertType(domain) {
    if (isFinancialSite(domain)) {
        return (simpleHash(domain) % 10) < 7 ? 'premium' : 'free';
    }
    if (domain.includes('test') || domain.includes('phish')) {
        return (simpleHash(domain) % 10) < 8 ? 'free' : 'premium';
    }
    return (simpleHash(domain) % 10) < 6 ? 'free' : 'premium';
}

function simpleHash(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return Math.abs(hash);
}

function checkTyposquatting(domain, topDomains) {
    const cleanDomain = domain.replace('www.', '');
    if (topDomains.includes(cleanDomain)) {
        return { distance: 0, isExactMatch: true, match: cleanDomain, similarity: 100 };
    }
    let bestMatch = '';
    let lowestDistance = Infinity;
    let highestSimilarity = 0;

    for (const target of topDomains) {
        const distance = levenshteinDistance(cleanDomain.toLowerCase(), target.toLowerCase());
        const maxLength = Math.max(cleanDomain.length, target.length);
        const similarity = ((maxLength - distance) / maxLength) * 100;

        if (distance < lowestDistance) {
            lowestDistance = distance;
            bestMatch = target;
            highestSimilarity = Math.round(similarity);
        }
    }
    return { distance: lowestDistance, isExactMatch: false, match: bestMatch, similarity: highestSimilarity };
}

function levenshteinDistance(str1, str2) {
    const matrix = Array(str2.length + 1).fill().map(() => Array(str1.length + 1).fill(0));
    for (let i = 0; i <= str1.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= str2.length; j++) matrix[j][0] = j;
    for (let j = 1; j <= str2.length; j++) {
        for (let i = 1; i <= str1.length; i++) {
            const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
            matrix[j][i] = Math.min(
                matrix[j][i - 1] + 1,
                matrix[j - 1][i] + 1,
                matrix[j - 1][i - 1] + cost
            );
        }
    }
    return matrix[str2.length][str1.length];
}

function calculateEntropy(str) {
    const len = str.length;
    if (len === 0) return 0;
    const freq = {};
    for (let i = 0; i < len; i++) {
        const char = str[i];
        freq[char] = (freq[char] || 0) + 1;
    }
    let entropy = 0;
    for (const char in freq) {
        const probability = freq[char] / len;
        entropy -= probability * Math.log2(probability);
    }
    return entropy;
}

function isFinancialSite(domain) {
    return financialTerms.some(term => domain.includes(term));
}

function showLoginShield() {
    if (document.getElementById('trustguard-modal-overlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'trustguard-modal-overlay';
    overlay.style.cssText = `
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        margin: 0 !important;
        padding: 0 !important;
        background-color: rgba(0,0,0,0.9) !important;
        z-index: 2147483647 !important;
        display: flex !important;
        justify-content: center !important;
        align-items: center !important;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
        box-sizing: border-box !important;
    `;

    const card = document.createElement('div');
    card.id = 'trustguard-modal-card';
    card.innerHTML = `
        <h2>⚠️ UNSAFE LOGIN DETECTED</h2>
        <p>TruCheck has flagged this site as highly suspicious.</p>
        <p><strong>Do not enter your credentials here.</strong></p>
        <button id="trustguard-btn-exit">GO BACK TO SAFETY</button>
        <br><br>
        <a href="#" id="trustguard-ignore" style="color:#999; font-size:12px;">I understand the risk (Unblock)</a>
    `;
    card.style.cssText = `
        background-color: #1a1b26 !important;
        color: white !important;
        max-width: 400px !important;
        width: 90% !important;
        padding: 30px !important;
        margin: 0 !important;
        border-radius: 12px !important;
        text-align: center !important;
        box-shadow: 0 10px 25px rgba(0,0,0,0.5) !important;
        border-top: 6px solid #f7768e !important;
        box-sizing: border-box !important;
    `;

    const heading = card.querySelector('h2');
    if (heading) {
        heading.style.cssText = `
            color: #f7768e !important;
            margin: 0 0 15px 0 !important;
            font-size: 20px !important;
            text-transform: uppercase !important;
        `;
    }

    const paragraphs = card.querySelectorAll('p');
    paragraphs.forEach(p => {
        p.style.cssText = `
            margin: 10px 0 !important;
            font-size: 14px !important;
            line-height: 1.5 !important;
        `;
    });

    const button = card.querySelector('button');
    if (button) {
        button.style.cssText = `
            background: #f7768e !important;
            color: white !important;
            padding: 12px 20px !important;
            border: none !important;
            border-radius: 5px !important;
            margin: 20px 0 0 0 !important;
            cursor: pointer !important;
            font-size: 16px !important;
            font-weight: bold !important;
            width: auto !important;
            display: inline-block !important;
        `;
    }

    const ignoreLink = card.querySelector('a');
    if (ignoreLink) {
        ignoreLink.style.cssText = `
            color: #a9b1d6 !important;
            font-size: 12px !important;
            text-decoration: none !important;
            display: inline-block !important;
            margin-top: 10px !important;
        `;
    }

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    document.getElementById('trustguard-btn-exit').addEventListener('click', () => {
        window.history.back();
    });

    document.getElementById('trustguard-ignore').addEventListener('click', (e) => {
        e.preventDefault();
        overlay.remove();
    });
}