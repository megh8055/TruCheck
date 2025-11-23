const API_BASE = 'http://localhost:3000/api';
let currentUser = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    // Check for Google OAuth callback
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('googleAuth') === 'success') {
        const email = urlParams.get('email');
        if (email) {
            localStorage.setItem('trucheck_user_email', email);
            fetchUserData(email);
            showNotification('Successfully signed in with Google!', 'success');
            // Clean URL
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }

    checkAuthStatus();
    setupEventListeners();
});

function setupEventListeners() {
    // Modal controls
    const modal = document.getElementById('authModal');
    const closeBtn = document.querySelector('.close');
    const loginLink = document.getElementById('loginLink');
    const getStartedBtn = document.getElementById('getStartedBtn');

    if (loginLink) {
        loginLink.addEventListener('click', (e) => {
            e.preventDefault();
            showModal();
        });
    }

    if (getStartedBtn) {
        getStartedBtn.addEventListener('click', () => {
            showModal();
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', hideModal);
    }

    if (modal) {
        window.addEventListener('click', (e) => {
            if (e.target === modal) hideModal();
        });
    }

    // Auth form toggles
    const showRegister = document.getElementById('showRegister');
    if (showRegister) {
        showRegister.addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('loginForm').style.display = 'none';
            document.getElementById('registerForm').style.display = 'block';
        });
    }

    const showLogin = document.getElementById('showLogin');
    if (showLogin) {
        showLogin.addEventListener('click', (e) => {
            e.preventDefault();
            document.getElementById('registerForm').style.display = 'none';
            document.getElementById('loginForm').style.display = 'block';
        });
    }

    // Login form
    const loginForm = document.getElementById('loginFormElement');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }

    // Register form
    const registerForm = document.getElementById('registerFormElement');
    if (registerForm) {
        registerForm.addEventListener('submit', handleRegister);
    }

    // Google Sign In
    const googleSignIn = document.getElementById('googleSignIn');
    if (googleSignIn) {
        googleSignIn.addEventListener('click', handleGoogleAuth);
    }

    const googleSignUpBtn = document.getElementById('googleSignUpBtn');
    if (googleSignUpBtn) {
        googleSignUpBtn.addEventListener('click', handleGoogleAuth);
    }

    // Plan selection buttons
    document.querySelectorAll('[data-plan]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const planType = e.target.dataset.plan;
            handlePlanSelection(planType);
        });
    });
}

function showModal() {
    document.getElementById('authModal').classList.add('active');
}

function hideModal() {
    document.getElementById('authModal').classList.remove('active');
}

function checkAuthStatus() {
    const userEmail = localStorage.getItem('trucheck_user_email');
    if (userEmail) {
        fetchUserData(userEmail);
    }
}

async function fetchUserData(email) {
    try {
        const response = await fetch(`${API_BASE}/user/${email}`);
        const userData = await response.json();

        if (userData) {
            currentUser = userData;
            updateUIForLoggedInUser();
        }
    } catch (error) {
        console.error('Error fetching user:', error);
    }
}

function updateUIForLoggedInUser() {
    const loginLink = document.getElementById('loginLink');
    loginLink.textContent = currentUser.email;
    loginLink.href = '/dashboard.html';
}

async function handleLogin(e) {
    e.preventDefault();

    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    try {
        const response = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (data.success) {
            currentUser = data.user;
            localStorage.setItem('trucheck_user_email', email);
            hideModal();
            updateUIForLoggedInUser();
            showNotification('Login successful! Redirecting...', 'success');
            setTimeout(() => {
                window.location.href = '/dashboard.html';
            }, 1000);
        } else {
            showNotification(data.error || 'Login failed', 'error');
        }
    } catch (error) {
        showNotification('Connection error. Please try again.', 'error');
    }
}

async function handleRegister(e) {
    e.preventDefault();

    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;
    const confirmPassword = document.getElementById('registerPasswordConfirm').value;

    if (password !== confirmPassword) {
        showNotification('Passwords do not match', 'error');
        return;
    }

    if (password.length < 6) {
        showNotification('Password must be at least 6 characters', 'error');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (data.success) {
            currentUser = data.user;
            localStorage.setItem('trucheck_user_email', email);
            hideModal();
            updateUIForLoggedInUser();
            showNotification('Account created successfully! Redirecting...', 'success');
            setTimeout(() => {
                window.location.href = '/dashboard.html';
            }, 1000);
        } else {
            showNotification(data.error || 'Registration failed', 'error');
        }
    } catch (error) {
        showNotification('Connection error. Please try again.', 'error');
    }
}

function handleGoogleAuth() {
    console.log('Google Sign-In button clicked');
    // Redirect to backend Google OAuth endpoint
    // Use the API_BASE but remove the '/api' suffix if it exists, or construct from root
    const baseUrl = API_BASE.replace('/api', '');
    const targetUrl = `${baseUrl}/auth/google`;
    console.log('Redirecting to:', targetUrl);

    try {
        window.location.href = targetUrl;
    } catch (e) {
        console.error('Redirection failed:', e);
        alert('Failed to redirect to Google Login. Check console for details.');
    }
}

async function handlePlanSelection(planType) {
    if (!currentUser) {
        showNotification('Please sign in first', 'error');
        showModal();
        return;
    }

    if (currentUser.subscription_status === 'active' && currentUser.subscription_plan === planType) {
        showNotification('You are already subscribed to this plan', 'info');
        return;
    }

    // Create Razorpay order
    try {
        const orderResponse = await fetch(`${API_BASE}/create-order`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                planType,
                email: currentUser.email
            })
        });

        const { order, plan } = await orderResponse.json();

        // Initialize Razorpay checkout
        const options = {
            key: 'rzp_test_your_key_id', // Replace with your Razorpay key
            amount: order.amount,
            currency: order.currency,
            name: 'TruCheck Pro',
            description: plan.name,
            order_id: order.id,
            handler: async function (response) {
                // Verify payment
                await verifyPayment(response, planType);
            },
            prefill: {
                email: currentUser.email
            },
            theme: {
                color: '#7aa2f7'
            }
        };

        const rzp = new Razorpay(options);
        rzp.open();

    } catch (error) {
        console.error('Payment error:', error);
        showNotification('Failed to initiate payment. Please try again.', 'error');
    }
}

async function verifyPayment(paymentResponse, planType) {
    try {
        const response = await fetch(`${API_BASE}/verify-payment`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                razorpay_order_id: paymentResponse.razorpay_order_id,
                razorpay_payment_id: paymentResponse.razorpay_payment_id,
                razorpay_signature: paymentResponse.razorpay_signature,
                email: currentUser.email,
                planType
            })
        });

        const data = await response.json();

        if (data.success) {
            showNotification('Payment successful! Your subscription is now active.', 'success');
            // Redirect to dashboard
            setTimeout(() => {
                window.location.href = '/dashboard.html';
            }, 2000);
        } else {
            showNotification('Payment verification failed. Please contact support.', 'error');
        }
    } catch (error) {
        console.error('Verification error:', error);
        showNotification('Payment verification failed. Please contact support.', 'error');
    }
}

function showNotification(message, type = 'info') {
    // Remove existing notifications
    const existing = document.querySelector('.notification');
    if (existing) existing.remove();

    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;

    const styles = {
        position: 'fixed',
        top: '20px',
        right: '20px',
        padding: '1rem 1.5rem',
        borderRadius: '8px',
        color: 'white',
        fontWeight: '600',
        zIndex: '3000',
        animation: 'slideInRight 0.3s ease-out',
        boxShadow: '0 10px 30px rgba(0,0,0,0.3)'
    };

    const backgrounds = {
        success: 'linear-gradient(135deg, #9ece6a, #7aa2f7)',
        error: 'linear-gradient(135deg, #f7768e, #ff9e64)',
        info: 'linear-gradient(135deg, #7aa2f7, #7dcfff)'
    };

    Object.assign(notification.style, styles);
    notification.style.background = backgrounds[type] || backgrounds.info;

    document.body.appendChild(notification);

    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.3s ease-in';
        setTimeout(() => notification.remove(), 300);
    }, 4000);
}

// Add keyframe animations
const styleSheet = document.createElement('style');
styleSheet.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`;
document.head.appendChild(styleSheet);
