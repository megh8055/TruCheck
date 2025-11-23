const API_BASE = 'http://localhost:3000/api';

document.addEventListener('DOMContentLoaded', () => {
    // Check for Google OAuth callback
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('googleAuth') === 'success') {
        const email = urlParams.get('email');
        if (email) {
            localStorage.setItem('trucheck_user_email', email);
            // Clean URL
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }

    // Check if user is logged in
    const storedEmail = localStorage.getItem('trucheck_user_email');
    if (storedEmail) {
        currentUserEmail = storedEmail;
        loadUserData(currentUserEmail);
    } else {
        showLoginPrompt();
    }

    setupEventListeners();
});

// State
let currentUserEmail = null;
let userProfile = null;
let monitoredEmails = [];

// Elements
const appContainer = document.querySelector('.app-container');
const loginContainer = document.getElementById('loginContainer');
const loginBtn = document.getElementById('loginBtn');
const loginEmailInput = document.getElementById('loginEmailInput');

const upgradeBtn = document.getElementById('upgradeBtn');
const paymentModal = document.getElementById('paymentModal');
const closeModal = document.querySelector('.close-modal');
const paymentForm = document.getElementById('paymentForm');
const userStatus = document.getElementById('userStatus');
const addMemberBtn = document.getElementById('addMemberBtn');
const newMemberInput = document.getElementById('newMemberEmail');
const memberList = document.getElementById('memberList');
const memberCount = document.getElementById('memberCount');
const alertPhone = document.getElementById('alertPhone');
const alertEmail = document.getElementById('alertEmail');
const saveAlertsBtn = document.getElementById('saveAlertsBtn');
const openPaymentModalBtn = document.getElementById('openPaymentModalBtn');

// Navigation elements
const navFamilyShield = document.getElementById('navFamilyShield');
const navAlertSettings = document.getElementById('navAlertSettings');
const navBilling = document.getElementById('navBilling');

function setupEventListeners() {
    // Login
    if (loginBtn) {
        loginBtn.addEventListener('click', handleLogin);
    }

    // Upgrade button - redirect to upgrade page
    if (upgradeBtn) {
        upgradeBtn.addEventListener('click', () => {
            window.location.href = 'upgrade.html';
        });
    }

    // Close modal
    if (closeModal) {
        closeModal.addEventListener('click', () => {
            paymentModal.classList.add('hidden');
        });
    }

    // Add Email to Monitor
    if (addMemberBtn) {
        addMemberBtn.addEventListener('click', () => {
            const email = newMemberInput.value.trim();
            if (email && validateEmail(email)) {
                addMonitoredEmail(email);
                newMemberInput.value = '';
            } else {
                alert('Please enter a valid email address.');
            }
        });
    }

    // Save Alerts
    if (saveAlertsBtn) {
        saveAlertsBtn.addEventListener('click', () => {
            saveAlertSettings();
        });
    }

    // Navigation
    if (navFamilyShield) {
        navFamilyShield.addEventListener('click', () => {
            showFamilyShield();
        });
    }

    if (navAlertSettings) {
        navAlertSettings.addEventListener('click', () => {
            showAlertSettings();
        });
    }

    if (navBilling) {
        navBilling.addEventListener('click', () => {
            showBilling();
        });
    }

    // Payment form submission
    if (paymentForm) {
        paymentForm.addEventListener('submit', (e) => {
            e.preventDefault();
            handlePayment();
        });
    }

    // Open payment modal
    if (openPaymentModalBtn) {
        openPaymentModalBtn.addEventListener('click', () => {
            paymentModal.classList.remove('hidden');
        });
    }
}

// New functions for navigation
function showFamilyShield() {
    // This is the default view, so we just need to update the active state
    updateActiveNav('navFamilyShield');
    // In a more complex app, we might show/hide different sections here
}

function showAlertSettings() {
    updateActiveNav('navAlertSettings');
    alert('Alert Settings section would be displayed here in a full implementation.');
}

function showBilling() {
    updateActiveNav('navBilling');
    alert('Billing section would be displayed here in a full implementation.');
}

function updateActiveNav(activeId) {
    // Remove active class from all nav items
    document.querySelectorAll('.sidebar nav li').forEach(item => {
        item.classList.remove('active');
    });
    
    // Add active class to clicked item
    const activeItem = document.getElementById(activeId);
    if (activeItem) {
        activeItem.classList.add('active');
    }
}

// Handle login
async function handleLogin() {
    const email = loginEmailInput.value.trim();
    if (!email || !validateEmail(email)) {
        alert('Please enter a valid email.');
        return;
    }

    try {
        // Try to get user data
        const response = await fetch(`${API_BASE}/user/${email}`);
        const userData = await response.json();

        if (userData.error) {
            // User doesn't exist, redirect to registration
            alert('User not found. Redirecting to registration...');
            window.location.href = 'pricing.html';
            return;
        }

        // Store user email and load data
        localStorage.setItem('trucheck_user_email', email);
        currentUserEmail = email;
        userProfile = userData;
        
        // Get monitored emails
        const emailsRes = await fetch(`${API_BASE}/monitor/${email}`);
        const emailsData = await emailsRes.json();
        monitoredEmails = emailsData.monitored_emails || [];
        
        // Update UI
        updateUI();
        
        // Hide login, show app
        loginContainer.classList.add('hidden');
        appContainer.classList.remove('hidden');
        
    } catch (error) {
        console.error('Login error:', error);
        alert('Failed to connect to server. Please ensure the backend is running.');
    }
}

// Handle payment (demo functionality)
async function handlePayment() {
    alert('Demo Mode: Payment simulation successful! In a production environment, this would process a real payment.');
    
    // Simulate a delay to mimic processing
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Close modal and show success
    paymentModal.classList.add('hidden');
    alert('Subscription activated successfully!');
    
    // Refresh user data to show updated status
    if (currentUserEmail) {
        loadUserData(currentUserEmail);
    }
}

function showLoginPrompt() {
    appContainer.classList.add('hidden');
    loginContainer.classList.remove('hidden');
}

async function loadUserData(email) {
    try {
        // Get User Profile
        const userRes = await fetch(`${API_BASE}/user/${email}`);
        const userData = await userRes.json();

        if (userData.error) {
            // User not found - redirect to pricing/registration
            localStorage.removeItem('trucheck_user_email');
            window.location.href = 'pricing.html';
            return;
        }

        userProfile = userData;
        currentUserEmail = email;

        // Get Monitored Emails
        const emailsRes = await fetch(`${API_BASE}/monitor/${email}`);
        const emailsData = await emailsRes.json();
        monitoredEmails = emailsData.monitored_emails || [];

        updateUI();

        // Hide login, show app
        loginContainer.classList.add('hidden');
        appContainer.classList.remove('hidden');

    } catch (error) {
        console.error('Error loading data:', error);
        alert('Failed to connect to server. Please ensure the backend is running.');
    }
}

function updateUI() {
    // Update subscription status
    const isActive = userProfile.subscription_status === 'active';
    const planName = userProfile.subscription_plan === 'family' ? 'Family Shield Pro' :
        userProfile.subscription_plan === 'company' ? 'Company Shield Enterprise' :
            'Free Plan';

    userStatus.innerText = planName;

    if (isActive) {
        userStatus.style.color = "#9ece6a";
        upgradeBtn.style.display = 'none';

        // Enable inputs
        if (addMemberBtn) addMemberBtn.disabled = false;
        if (newMemberInput) newMemberInput.disabled = false;
        if (alertPhone) alertPhone.disabled = false;
        if (alertEmail) alertEmail.disabled = false;
        if (saveAlertsBtn) saveAlertsBtn.disabled = false;

        // Populate Alert Fields
        if (alertPhone) alertPhone.value = userProfile.phone || '';
        if (alertEmail) alertEmail.value = userProfile.alert_email || '';
    } else {
        userStatus.style.color = "#f7768e";
        upgradeBtn.style.display = 'inline-block';

        // Disable inputs for free users
        if (addMemberBtn) addMemberBtn.disabled = true;
        if (newMemberInput) newMemberInput.disabled = true;
        if (alertPhone) alertPhone.disabled = true;
        if (alertEmail) alertEmail.disabled = true;
        if (saveAlertsBtn) saveAlertsBtn.disabled = true;
    }

    // Render Monitored Emails
    renderMonitoredEmails();
}

function renderMonitoredEmails() {
    if (!memberList) return;

    memberList.innerHTML = '';

    const maxEmails = userProfile.subscription_plan === 'family' ? 4 :
        userProfile.subscription_plan === 'company' ? 1000 : 0;

    if (memberCount) {
        memberCount.innerText = `${monitoredEmails.length}/${maxEmails}`;
    }

    if (monitoredEmails.length === 0) {
        memberList.innerHTML = '<li class="empty-state">No emails being monitored yet.</li>';
        return;
    }

    monitoredEmails.forEach((item) => {
        const li = document.createElement('li');
        li.className = 'member-item';

        const statusClass = item.breach_status === 'breached' ? 'status-leaked' : 'status-safe';
        const statusText = item.breach_status === 'breached'
            ? `⚠️ BREACHED (${item.breach_count} breach${item.breach_count > 1 ? 'es' : ''})`
            : item.breach_status === 'checking' ? '🔍 Checking...' : '✅ Safe';

        li.innerHTML = `
            <div>
                <div class="member-email">${item.email}</div>
                <span class="member-status ${statusClass}">${statusText}</span>
                ${item.last_checked ? `<small style="color: var(--text-muted);">Last checked: ${new Date(item.last_checked).toLocaleString()}</small>` : ''}
            </div>
            <button class="remove-btn" data-email="${item.email}">&times;</button>
        `;

        li.querySelector('.remove-btn').addEventListener('click', () => removeMonitoredEmail(item.email));
        memberList.appendChild(li);
    });
}

async function addMonitoredEmail(email) {
    try {
        const response = await fetch(`${API_BASE}/monitor/add`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userEmail: currentUserEmail,
                emailToMonitor: email
            })
        });

        const result = await response.json();

        if (result.error) {
            alert(result.error);
        } else {
            // Reload monitored emails
            loadUserData(currentUserEmail);

            // Show breach status
            if (result.breach_status) {
                const status = result.breach_status;
                if (status.status === 'breached') {
                    alert(`⚠️ WARNING: ${email} has been found in ${status.count} data breach${status.count > 1 ? 'es' : ''}!`);
                } else {
                    alert(`✅ Good news! ${email} has not been found in any known data breaches.`);
                }
            }
        }
    } catch (error) {
        console.error('Error adding email:', error);
        alert('Failed to add email. Please try again.');
    }
}

async function removeMonitoredEmail(email) {
    if (!confirm(`Remove ${email} from monitoring?`)) return;

    try {
        const response = await fetch(`${API_BASE}/monitor/remove`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userEmail: currentUserEmail,
                emailToRemove: email
            })
        });

        const result = await response.json();

        if (result.success) {
            loadUserData(currentUserEmail);
        }
    } catch (error) {
        console.error('Error removing email:', error);
        alert('Failed to remove email. Please try again.');
    }
}

async function saveAlertSettings() {
    try {
        const response = await fetch(`${API_BASE}/settings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: currentUserEmail,
                phone: alertPhone.value,
                alert_email: alertEmail.value
            })
        });

        const result = await response.json();

        if (result.success) {
            alert('Alert settings saved successfully!');
        } else {
            alert('Failed to save settings.');
        }
    } catch (error) {
        console.error('Error saving settings:', error);
        alert('Failed to save settings. Please try again.');
    }
}

function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Refresh breach status button
const refreshBtn = document.createElement('button');
refreshBtn.textContent = '🔄 Refresh Breach Status';
refreshBtn.className = 'btn-secondary';
refreshBtn.style.marginTop = '1rem';
refreshBtn.addEventListener('click', async () => {
    if (monitoredEmails.length === 0) {
        alert('No emails to scan.');
        return;
    }

    refreshBtn.disabled = true;
    refreshBtn.textContent = '⏳ Scanning...';

    try {
        const response = await fetch(`${API_BASE}/scan-all`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userEmail: currentUserEmail })
        });

        const result = await response.json();

        if (result.success) {
            alert(`Scan complete! Checked ${result.results.length} email(s).`);
            loadUserData(currentUserEmail);
        }
    } catch (error) {
        console.error('Scan error:', error);
        alert('Scan failed. Please try again.');
    } finally {
        refreshBtn.disabled = false;
        refreshBtn.textContent = '🔄 Refresh Breach Status';
    }
});

// Add refresh button to UI
document.addEventListener('DOMContentLoaded', () => {
    const memberSection = document.querySelector('.add-member-form');
    if (memberSection && memberSection.parentElement) {
        memberSection.parentElement.appendChild(refreshBtn);
    }
});
