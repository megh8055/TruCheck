const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const bcrypt = require('bcrypt');
const axios = require('axios');
const crypto = require('crypto');
const session = require('express-session');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const nodemailer = require('nodemailer');
require('dotenv').config();

const db = require('./database');
const Razorpay = require('razorpay');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
    origin: true,
    credentials: true
}));
app.use(bodyParser.json());
app.use(session({
    secret: process.env.SESSION_SECRET || 'trucheck_secret_key',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false } // Set to true in production with HTTPS
}));
app.use(passport.initialize());
app.use(passport.session());

// Serve static files from the TruCheck directory
const path = require('path');
app.use(express.static(path.join(__dirname, '../TruCheck')));

// Razorpay instance
const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder',
    key_secret: process.env.RAZORPAY_KEY_SECRET || 'placeholder_secret'
});

// Check if Razorpay is properly configured
const isRazorpayConfigured = process.env.RAZORPAY_KEY_ID && 
                             process.env.RAZORPAY_KEY_ID !== 'rzp_test_placeholder' && 
                             process.env.RAZORPAY_KEY_SECRET && 
                             process.env.RAZORPAY_KEY_SECRET !== 'placeholder_secret';

// Email transporter
const emailTransporter = nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
    }
});

// HIBP API Key
const HIBP_API_KEY = process.env.HIBP_API_KEY || 'placeholder_hibp_key';

// Pricing Plans
const PLANS = {
    family: {
        name: 'Family Shield Pro',
        price: 200,
        currency: 'INR',
        max_emails: 4,
        features: [
            'Monitor up to 4 Gmail accounts',
            'Real-time breach detection',
            'Instant email alerts',
            'Advanced phishing protection',
            '24/7 Dark web monitoring',
            'Priority support'
        ]
    },
    company: {
        name: 'Company Shield Enterprise',
        price: 48000,
        currency: 'INR',
        max_emails: 1000,
        features: [
            'Monitor up to 1000 email accounts',
            'Enterprise-grade breach detection',
            'Dedicated account manager',
            'Custom security policies',
            'API access',
            'Advanced analytics dashboard',
            'Compliance reporting',
            'SSO integration',
            'Priority 24/7 support'
        ]
    }
};

// === GOOGLE OAUTH SETUP ===

passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID || 'placeholder',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || 'placeholder',
    callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/auth/google/callback'
},
    async (accessToken, refreshToken, profile, done) => {
        try {
            const email = profile.emails[0].value;
            const googleId = profile.id;

            // Check if user exists
            db.get("SELECT * FROM users WHERE email = ? OR google_id = ?", [email, googleId], (err, user) => {
                if (err) return done(err);

                if (user) {
                    // === EXISTING USER ===

                    // Record login history
                    db.run(
                        "INSERT INTO login_history (user_id, email, login_method, status) VALUES (?, ?, 'google', 'success')",
                        [user.id, email]
                    );

                    // Update google_id if not set
                    if (!user.google_id) {
                        db.run("UPDATE users SET google_id = ? WHERE id = ?", [googleId, user.id]);
                    }
                    return done(null, user);

                } else {
                    // === NEW USER ===

                    db.run(
                        "INSERT INTO users (email, google_id) VALUES (?, ?)",
                        [email, googleId],
                        function (err) {
                            if (err) return done(err);

                            const userId = this.lastID;

                            // Record login history
                            db.run(
                                "INSERT INTO login_history (user_id, email, login_method, status) VALUES (?, ?, 'google', 'success')",
                                [userId, email]
                            );

                            db.get("SELECT * FROM users WHERE id = ?", [userId], (err, newUser) => {
                                return done(err, newUser);
                            });
                        }
                    );
                }
            });
        } catch (error) {
            return done(error);
        }
    }));

passport.serializeUser((user, done) => {
    done(null, user.id);
});

passport.deserializeUser((id, done) => {
    db.get("SELECT * FROM users WHERE id = ?", [id], (err, user) => {
        done(err, user);
    });
});

// === AUTHENTICATION ROUTES ===

// Register
app.post('/api/register', async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password required' });
    }

    if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    try {
        // Check if user already exists
        db.get("SELECT * FROM users WHERE email = ?", [email], async (err, existingUser) => {
            if (err) return res.status(500).json({ error: 'Database error' });

            if (existingUser) {
                return res.status(400).json({ error: 'Email already registered. Please sign in.' });
            }

            // Hash password
            const hashedPassword = await bcrypt.hash(password, 10);

            // Create user
            db.run(
                "INSERT INTO users (email, password, subscription_plan, subscription_status) VALUES (?, ?, 'free', 'inactive')",
                [email, hashedPassword],
                function (err) {
                    if (err) {
                        console.error('Registration error:', err);
                        return res.status(500).json({ error: 'Failed to create account' });
                    }

                    res.json({
                        success: true,
                        user: {
                            id: this.lastID,
                            email,
                            subscription_plan: 'free',
                            subscription_status: 'inactive'
                        }
                    });
                }
            );
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Server error during registration' });
    }
});

// Login
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password required' });
    }

    db.get("SELECT * FROM users WHERE email = ?", [email], async (err, user) => {
        if (err) {
            console.error('Login error:', err);
            return res.status(500).json({ error: 'Database error' });
        }

        if (!user) {
            return res.status(400).json({ error: 'No account found with this email. Please sign up first.' });
        }

        if (!user.password) {
            return res.status(400).json({ error: 'This account uses Google Sign-In. Please use "Sign in with Google" button.' });
        }

        try {
            const match = await bcrypt.compare(password, user.password);

            if (match) {
                const { password, ...userData } = user;

                // Record login history
                db.run(
                    "INSERT INTO login_history (user_id, email, login_method, ip_address, status) VALUES (?, ?, 'password', ?, 'success')",
                    [user.id, email, req.ip]
                );

                res.json({ success: true, user: userData });
            } else {
                res.status(401).json({ error: 'Incorrect password' });
            }
        } catch (error) {
            console.error('Password comparison error:', error);
            res.status(500).json({ error: 'Login failed' });
        }
    });
});

// Google OAuth routes
app.get('/auth/google',
    passport.authenticate('google', { scope: ['profile', 'email'] })
);

app.get('/auth/google/callback',
    passport.authenticate('google', { failureRedirect: '/pricing.html' }),
    (req, res) => {
        // Successful authentication
        const userEmail = req.user.email;
        res.redirect(`/dashboard.html?googleAuth=success&email=${encodeURIComponent(userEmail)}`);
    }
);

// Get User Profile
app.get('/api/user/:email', (req, res) => {
    const { email } = req.params;

    db.get("SELECT * FROM users WHERE email = ?", [email], (err, row) => {
        if (err) {
            console.error('Get user error:', err);
            return res.status(500).json({ error: 'Database error' });
        }

        if (!row) {
            return res.status(404).json({ error: 'User not found' });
        }

        const { password, ...userData } = row;
        res.json(userData);
    });
});

// === PAYMENT & SUBSCRIPTION ROUTES ===

// Get Pricing Plans
app.get('/api/plans', (req, res) => {
    res.json({ plans: PLANS });
});

// Create Razorpay Order
app.post('/api/create-order', (req, res) => {
    // Check if Razorpay is properly configured
    if (!isRazorpayConfigured) {
        return res.status(500).json({ 
            error: 'Payment system not configured. Please contact the administrator to set up Razorpay keys.' 
        });
    }
    
    const { planType, email } = req.body;

    if (!PLANS[planType]) {
        return res.status(400).json({ error: 'Invalid plan type' });
    }

    const plan = PLANS[planType];
    const options = {
        amount: plan.price * 100, // Amount in paise
        currency: plan.currency,
        receipt: `order_${email}_${Date.now()}`,
        notes: {
            email,
            plan_type: planType,
            plan_name: plan.name
        }
    };

    razorpay.orders.create(options, (err, order) => {
        if (err) {
            console.error('Razorpay Order Error:', err);
            return res.status(500).json({ error: 'Failed to create payment order. Please check your Razorpay configuration.' });
        }
        res.json({ order, plan });
    });
});

// Verify Payment & Activate Subscription
app.post('/api/verify-payment', (req, res) => {
    const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        email,
        planType
    } = req.body;

    // Verify signature
    const text = razorpay_order_id + '|' + razorpay_payment_id;
    const expectedSignature = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || 'placeholder_secret')
        .update(text)
        .digest('hex');

    if (expectedSignature !== razorpay_signature) {
        return res.status(400).json({ error: 'Invalid payment signature' });
    }

    const plan = PLANS[planType];
    const startDate = new Date();
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 1); // 1 month subscription

    // Get user
    db.get("SELECT id FROM users WHERE email = ?", [email], (err, user) => {
        if (err || !user) {
            console.error('User lookup error:', err);
            return res.status(404).json({ error: 'User not found' });
        }

        // Update user subscription status
        db.run(
            `UPDATE users 
             SET subscription_plan = ?, 
                 subscription_status = 'active',
                 subscription_start = ?,
                 subscription_end = ?
             WHERE id = ?`,
            [planType, startDate.toISOString(), endDate.toISOString(), user.id],
            (err) => {
                if (err) {
                    console.error('Update subscription error:', err);
                    return res.status(500).json({ error: 'Failed to activate subscription' });
                }

                // Create subscription record
                db.run(
                    `INSERT INTO subscriptions 
                     (user_id, plan_type, plan_name, price, max_emails, status, payment_id, started_at, expires_at)
                     VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
                    [user.id, planType, plan.name, plan.price, plan.max_emails, razorpay_payment_id, startDate, endDate]
                );

                // Create transaction record
                db.run(
                    `INSERT INTO transactions 
                     (user_id, payment_gateway, payment_id, order_id, amount, status, plan_type)
                     VALUES (?, 'razorpay', ?, ?, ?, 'completed', ?)`,
                    [user.id, razorpay_payment_id, razorpay_order_id, plan.price, planType]
                );

                // Send confirmation email
                sendPaymentConfirmationEmail(email, plan, endDate);

                res.json({
                    success: true,
                    message: 'Payment verified and subscription activated',
                    subscription: {
                        plan: planType,
                        started_at: startDate,
                        expires_at: endDate
                    }
                });
            }
        );
    });
});

// === EMAIL MONITORING ROUTES ===

// Add Email to Monitor
app.post('/api/monitor/add', async (req, res) => {
    const { userEmail, emailToMonitor } = req.body;

    db.get("SELECT id, subscription_plan, subscription_status FROM users WHERE email = ?", [userEmail], async (err, user) => {
        if (err || !user) {
            console.error('User lookup error:', err);
            return res.status(404).json({ error: 'User not found' });
        }

        if (user.subscription_status !== 'active') {
            return res.status(403).json({ error: 'Active subscription required. Please upgrade to add emails.' });
        }

        // Check email count limit
        db.get(
            "SELECT COUNT(*) as count FROM monitored_emails WHERE user_id = ?",
            [user.id],
            async (err, row) => {
                if (err) {
                    console.error('Count error:', err);
                    return res.status(500).json({ error: 'Database error' });
                }

                const plan = PLANS[user.subscription_plan];
                if (!plan) {
                    return res.status(400).json({ error: 'Invalid subscription plan' });
                }

                if (row.count >= plan.max_emails) {
                    return res.status(400).json({
                        error: `Maximum ${plan.max_emails} emails allowed for ${plan.name} plan`
                    });
                }

                // Check HIBP for this email
                const breachStatus = await checkHIBP(emailToMonitor);

                db.run(
                    `INSERT INTO monitored_emails 
                     (user_id, email, breach_status, breach_count, last_checked)
                     VALUES (?, ?, ?, ?, ?)`,
                    [user.id, emailToMonitor, breachStatus.status, breachStatus.count, new Date().toISOString()],
                    function (err) {
                        if (err) {
                            console.error('Insert monitored email error:', err);
                            if (err.message && err.message.includes('UNIQUE')) {
                                return res.status(400).json({ error: 'This email is already being monitored' });
                            }
                            return res.status(500).json({ error: 'Failed to add email' });
                        }

                        // Send alert if breached
                        if (breachStatus.status === 'breached') {
                            sendBreachAlertEmail(userEmail, emailToMonitor, breachStatus);
                        }

                        res.json({
                            success: true,
                            email: emailToMonitor,
                            breach_status: breachStatus
                        });
                    }
                );
            }
        );
    });
});

// Get Monitored Emails
app.get('/api/monitor/:userEmail', (req, res) => {
    const { userEmail } = req.params;

    db.get("SELECT id FROM users WHERE email = ?", [userEmail], (err, user) => {
        if (err || !user) {
            console.error('User lookup error:', err);
            return res.status(404).json({ error: 'User not found' });
        }

        db.all(
            "SELECT * FROM monitored_emails WHERE user_id = ? ORDER BY created_at DESC",
            [user.id],
            (err, rows) => {
                if (err) {
                    console.error('Get monitored emails error:', err);
                    return res.status(500).json({ error: 'Database error' });
                }
                res.json({ monitored_emails: rows || [] });
            }
        );
    });
});

// Remove Monitored Email
app.delete('/api/monitor/remove', (req, res) => {
    const { userEmail, emailToRemove } = req.body;

    db.get("SELECT id FROM users WHERE email = ?", [userEmail], (err, user) => {
        if (err || !user) {
            return res.status(404).json({ error: 'User not found' });
        }

        db.run(
            "DELETE FROM monitored_emails WHERE user_id = ? AND email = ?",
            [user.id, emailToRemove],
            function (err) {
                if (err) {
                    console.error('Delete monitored email error:', err);
                    return res.status(500).json({ error: 'Failed to remove email' });
                }
                res.json({ success: true });
            }
        );
    });
});

// === HIBP BREACH CHECK ===
async function checkHIBP(email) {
    if (!HIBP_API_KEY || HIBP_API_KEY === 'placeholder_hibp_key') {
        console.warn('Warning: HIBP API key not configured. Returning mock data.');
        // Return mock data for testing
        return { status: 'safe', count: 0, breaches: [] };
    }

    try {
        const response = await axios.get(
            `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}`,
            {
                headers: {
                    'hibp-api-key': HIBP_API_KEY,
                    'user-agent': 'TruCheck-Extension'
                },
                timeout: 10000
            }
        );

        if (response.status === 200) {
            const breaches = response.data;
            return {
                status: 'breached',
                count: breaches.length,
                breaches: breaches.map(b => ({
                    name: b.Name,
                    domain: b.Domain,
                    breach_date: b.BreachDate,
                    data_classes: b.DataClasses
                }))
            };
        }
    } catch (error) {
        if (error.response && error.response.status === 404) {
            return { status: 'safe', count: 0, breaches: [] };
        }
        console.error('HIBP Error:', error.message);
        return { status: 'error', count: 0, breaches: [] };
    }
}

// Manual Breach Check Endpoint
app.post('/api/check-breach', async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });

    const result = await checkHIBP(email);
    res.json(result);
});

// Scan All Monitored Emails
app.post('/api/scan-all', async (req, res) => {
    const { userEmail } = req.body;

    db.get("SELECT id FROM users WHERE email = ?", [userEmail], async (err, user) => {
        if (err || !user) {
            return res.status(404).json({ error: 'User not found' });
        }

        db.all(
            "SELECT * FROM monitored_emails WHERE user_id = ?",
            [user.id],
            async (err, emails) => {
                if (err) {
                    return res.status(500).json({ error: 'Database error' });
                }

                const results = [];
                for (const monitoredEmail of emails) {
                    const breachData = await checkHIBP(monitoredEmail.email);

                    // Update database
                    db.run(
                        `UPDATE monitored_emails 
                         SET breach_status = ?, breach_count = ?, last_checked = ?
                         WHERE id = ?`,
                        [breachData.status, breachData.count, new Date().toISOString(), monitoredEmail.email]
                    );

                    // Send alert if newly breached
                    if (breachData.status === 'breached' && monitoredEmail.breach_status !== 'breached') {
                        sendBreachAlertEmail(userEmail, monitoredEmail.email, breachData);
                    }

                    results.push({
                        email: monitoredEmail.email,
                        ...breachData
                    });

                    // Small delay to avoid rate limiting
                    await new Promise(resolve => setTimeout(resolve, 1500));
                }

                res.json({ success: true, results });
            }
        );
    });
});

// === ALERT SETTINGS ===

// Update Alert Settings
app.post('/api/settings', (req, res) => {
    const { email, phone, alert_email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });

    db.run(
        "UPDATE users SET phone = ?, alert_email = ? WHERE email = ?",
        [phone, alert_email, email],
        function (err) {
            if (err) {
                console.error('Update settings error:', err);
                return res.status(500).json({ error: 'Failed to update settings' });
            }
            res.json({ success: true });
        }
    );
});

// === EMAIL FUNCTIONS ===

function sendPaymentConfirmationEmail(userEmail, plan, expiryDate) {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
        console.log('Email not configured. Skipping payment confirmation email.');
        return;
    }

    const mailOptions = {
        from: `TruCheck Security <${process.env.EMAIL_USER}>`,
        to: userEmail,
        subject: '🎉 Welcome to TruCheck Premium!',
        html: `
            <h2>Payment Successful!</h2>
            <p>Thank you for subscribing to <strong>${plan.name}</strong>.</p>
            <h3>Your Subscription Details:</h3>
            <ul>
                <li><strong>Plan:</strong> ${plan.name}</li>
                <li><strong>Price:</strong> ₹${plan.price}/month</li>
                <li><strong>Max Emails:</strong> ${plan.max_emails}</li>
                <li><strong>Expires:</strong> ${expiryDate.toLocaleDateString()}</li>
            </ul>
            <p>You can now start monitoring your emails for data breaches!</p>
            <p>Visit your <a href="http://localhost:3000/dashboard.html">Dashboard</a> to add emails.</p>
            <p>Thank you for choosing TruCheck! 🛡️</p>
        `
    };

    emailTransporter.sendMail(mailOptions, (error, info) => {
        if (error) {
            console.error('Email send error:', error);
        } else {
            console.log('Payment confirmation email sent:', info.response);
        }
    });
}

function sendBreachAlertEmail(userEmail, breachedEmail, breachData) {
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
        console.log('Email not configured. Skipping breach alert email.');
        return;
    }

    const breachList = breachData.breaches.map(b =>
        `<li><strong>${b.name}</strong> (${b.breach_date}) - Data: ${b.data_classes.join(', ')}</li>`
    ).join('');

    const mailOptions = {
        from: `TruCheck Security Alerts <${process.env.EMAIL_USER}>`,
        to: userEmail,
        subject: `⚠️ DATA BREACH ALERT: ${breachedEmail}`,
        html: `
            <h2 style="color: #f87171;">⚠️ Data Breach Detected!</h2>
            <p>We found <strong>${breachData.count}</strong> data breach${breachData.count > 1 ? 'es' : ''} affecting:</p>
            <p style="font-size: 18px; color: #7aa2f7;"><strong>${breachedEmail}</strong></p>
            
            <h3>Breaches Found:</h3>
            <ul>${breachList}</ul>
            
            <h3>What You Should Do:</h3>
            <ol>
                <li>Change your password immediately for ${breachedEmail}</li>
                <li>Enable two-factor authentication (2FA) if available</li>
                <li>Check for suspicious activity on your accounts</li>
                <li>Consider changing passwords on other sites if you reused this password</li>
            </ol>
            
            <p>View full details in your <a href="http://localhost:3000/dashboard.html">TruCheck Dashboard</a>.</p>
            <p style="color: #888;">This is an automated security alert from TruCheck.</p>
        `
    };

    emailTransporter.sendMail(mailOptions, (error, info) => {
        if (error) {
            console.error('Breach alert email error:', error);
        } else {
            console.log('Breach alert email sent:', info.response);
        }
    });
}

// === SERVER START ===
app.listen(PORT, () => {
    console.log(`\n🚀 TruCheck Server running on http://localhost:${PORT}`);
    console.log(`💳 Payment gateway: Razorpay ${process.env.RAZORPAY_KEY_ID !== 'rzp_test_placeholder' ? '✅' : '⚠️  (Please configure)'}`);
    console.log(`🔐 Breach monitoring: HIBP API ${process.env.HIBP_API_KEY !== 'placeholder_hibp_key' ? '✅' : '⚠️  (Please configure)'}`);
    console.log(`📧 Email alerts: ${process.env.EMAIL_USER ? '✅' : '⚠️  (Please configure)'}`);

    const googleConfigured = process.env.GOOGLE_CLIENT_ID &&
        process.env.GOOGLE_CLIENT_ID !== 'placeholder' &&
        process.env.GOOGLE_CLIENT_ID !== 'your_google_client_id';

    console.log(`🔑 Google OAuth: ${googleConfigured ? '✅' : '⚠️  (Please configure GOOGLE_CLIENT_ID & SECRET in .env)'}`);

    if (!googleConfigured) {
        console.log('   -> Google Sign-In will fail until you add valid credentials.');
    }

    console.log(`\n💾 Database: trucheck.db`);
    console.log(`📍 Credentials stored in: users table (bcrypt hashed)`);
    console.log(`\nReady to accept connections!\n`);
});
