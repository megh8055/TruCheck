const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'trucheck.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        initDb();
    }
});

function initDb() {
    db.serialize(() => {
        // Users Table
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            password TEXT,
            google_id TEXT,
            subscription_plan TEXT DEFAULT 'free',
            subscription_status TEXT DEFAULT 'inactive',
            subscription_start DATETIME,
            subscription_end DATETIME,
            phone TEXT,
            alert_email TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // Subscriptions Table
        db.run(`CREATE TABLE IF NOT EXISTS subscriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            plan_type TEXT NOT NULL,
            plan_name TEXT NOT NULL,
            price REAL NOT NULL,
            max_emails INTEGER NOT NULL,
            status TEXT DEFAULT 'pending',
            payment_id TEXT,
            started_at DATETIME,
            expires_at DATETIME,
            auto_renew INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )`);

        // Monitored Emails Table (for Family/Company plans)
        db.run(`CREATE TABLE IF NOT EXISTS monitored_emails (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            email TEXT NOT NULL,
            breach_status TEXT DEFAULT 'checking',
            last_checked DATETIME,
            breach_count INTEGER DEFAULT 0,
            last_breach_date DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )`);

        // Breach Alerts Table
        db.run(`CREATE TABLE IF NOT EXISTS breach_alerts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            monitored_email_id INTEGER NOT NULL,
            breach_name TEXT NOT NULL,
            breach_date TEXT,
            data_classes TEXT,
            alerted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (monitored_email_id) REFERENCES monitored_emails (id)
        )`);

        // Transactions Table
        db.run(`CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            payment_gateway TEXT,
            payment_id TEXT,
            order_id TEXT,
            amount REAL NOT NULL,
            currency TEXT DEFAULT 'INR',
            status TEXT DEFAULT 'pending',
            plan_type TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id)
        )`);

        // Login History Table
        db.run(`CREATE TABLE IF NOT EXISTS login_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            email TEXT,
            login_method TEXT,
            ip_address TEXT,
            user_agent TEXT,
            login_time DATETIME DEFAULT CURRENT_TIMESTAMP,
            status TEXT DEFAULT 'success'
        )`);

        console.log("Database tables initialized.");
    });
}

module.exports = db;
