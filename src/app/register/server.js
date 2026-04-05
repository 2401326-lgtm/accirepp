const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bcrypt = require('bcryptjs');

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));

/* DATABASE CONNECTION */
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'accirepp_db'
});
let dbConnected = false;
db.connect(err => {
    if (err) {
        console.error('MySQL connection error:', err.message || err);
        dbConnected = false;
        // Do not throw — allow server to start so the UI can show a helpful message
        return;
    }
    dbConnected = true;
    console.log('MySQL Connected');
});

const RETRYABLE_SCHEMA_ERRORS = new Set([
    'ER_NO_SUCH_TABLE',
    'ER_BAD_FIELD_ERROR',
    'ER_WRONG_VALUE_COUNT_ON_ROW'
]);

function isSchemaMismatchError(err) {
    return !!err && typeof err.code === 'string' && RETRYABLE_SCHEMA_ERRORS.has(err.code);
}

function isBcryptHash(value) {
    return typeof value === 'string' && value.startsWith('$2');
}

function verifyPassword(inputPassword, storedPassword) {
    if (!storedPassword || typeof storedPassword !== 'string') {
        return false;
    }

    if (isBcryptHash(storedPassword)) {
        return bcrypt.compareSync(inputPassword, storedPassword);
    }

    // Legacy compatibility for old rows created with plain-text passwords.
    return inputPassword === storedPassword;
}

function upgradeLegacyPassword(userId, plainPassword) {
    const hashed = bcrypt.hashSync(plainPassword, 10);
    db.query('UPDATE users SET password=? WHERE id=?', [hashed, userId], (err) => {
        if (err) {
            console.warn('Unable to upgrade legacy password hash for user', userId, err.message || err);
        }
    });
}

function normalizeReport(input) {
    const reporterName = typeof input?.reporterName === 'string' ? input.reporterName.trim() : '';
    const dateRaw = typeof input?.date === 'string' ? input.date.trim() : '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw)
        ? dateRaw
        : new Date().toISOString().slice(0, 10);

    return {
        reporterName,
        date,
        location: typeof input?.location === 'string' ? input.location.trim() : '',
        description: typeof input?.description === 'string' ? input.description.trim() : '',
        injury: typeof input?.injury === 'string' ? input.injury.trim() : '',
        vehicleType: typeof input?.vehicleType === 'string' ? input.vehicleType.trim() : '',
        photo: typeof input?.photo === 'string' ? input.photo : null
    };
}

function insertReportWithFallback(report, callback) {
    const attempts = [
        {
            sql: 'INSERT INTO accident_reports (username, report_date, accident_location, accident_description, injury_details, vehicle_type, photo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
            values: [
                report.reporterName || null,
                report.date,
                report.location,
                report.description,
                report.injury,
                report.vehicleType,
                report.photo
            ]
        },
        {
            sql: 'INSERT INTO accident_reports (reporter_name, report_date, location, description, injury, vehicle_type, photo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
            values: [
                report.reporterName || null,
                report.date,
                report.location,
                report.description,
                report.injury,
                report.vehicleType,
                report.photo
            ]
        },
        {
            // Last fallback for older DB setups still using the `reports` table.
            sql: 'INSERT INTO reports(reporter_name, location, description, photo, created_at) VALUES(?,?,?, ?, NOW())',
            values: [
                report.reporterName || null,
                report.location,
                report.description,
                report.photo
            ]
        }
    ];

    const runAttempt = (index, lastError) => {
        if (index >= attempts.length) {
            return callback(lastError || new Error('No report insert attempts available'));
        }

        const attempt = attempts[index];
        db.query(attempt.sql, attempt.values, (err, result) => {
            if (!err) {
                return callback(null, result.insertId);
            }

            if (index < attempts.length - 1 && isSchemaMismatchError(err)) {
                return runAttempt(index + 1, err);
            }

            return callback(err);
        });
    };

    runAttempt(0, null);
}

function deleteAllReportsWithFallback(callback) {
    const attempts = [
        'DELETE FROM accident_reports',
        'DELETE FROM reports'
    ];

    const runAttempt = (index, lastError) => {
        if (index >= attempts.length) {
            return callback(lastError || new Error('No report delete attempts available'));
        }

        db.query(attempts[index], (err, result) => {
            if (!err) {
                return callback(null, result.affectedRows || 0);
            }

            if (index < attempts.length - 1 && isSchemaMismatchError(err)) {
                return runAttempt(index + 1, err);
            }

            return callback(err);
        });
    };

    runAttempt(0, null);
}

/* REGISTER */
app.post('/register', (req, res) => {
    const username = (req.body?.username || '').trim();
    const password = (req.body?.password || '').trim();

    if (!username || !password) return res.status(400).json({ message: 'Missing username or password' });
    if (!dbConnected) return res.status(503).json({ success: false, message: 'Database unavailable' });

    // Hash password before storing
    const hashed = bcrypt.hashSync(password, 10);

    const sql = "INSERT INTO users(username,password,registered_at) VALUES(?,?,CURDATE())";

    db.query(sql, [username, hashed], (err) => {
        if (err) {
            if (err.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ success: false, message: 'Username exists' });
            }

            console.error('DB error on /register:', err);
            return res.status(500).json({ success: false, message: 'Failed to register user' });
        }

        return res.json({ success: true, message: 'Registered Successfully' });
    });
});

/* LOGIN */
app.post('/login', (req, res) => {
    const username = (req.body?.username || '').trim();
    const password = (req.body?.password || '').trim();
    if (!username || !password) return res.status(400).json({ success: false });

    if (!dbConnected) return res.status(503).json({ success: false, message: 'Database unavailable' });

    const sql = 'SELECT * FROM users WHERE username=?';

    db.query(sql, [username], (err, result) => {
        if (err) {
            console.error('DB error on /login:', err);
            return res.status(500).json({ success: false });
        }
        if (!result || result.length === 0) return res.json({ success: false });

        const user = result[0];
        const match = verifyPassword(password, user.password);
        if (match) {
            if (!isBcryptHash(user.password)) {
                upgradeLegacyPassword(user.id, password);
            }

            const { password: ignoredPassword, ...safeUser } = user;
            return res.json({ success: true, user: safeUser });
        }
        return res.json({ success: false });
    });
});

/* REPORTS */
app.post('/reports', (req, res) => {
    const report = normalizeReport(req.body || {});

    if (!report.location || !report.description) {
        return res.status(400).json({ success: false, message: 'Location and description are required' });
    }

    if (!dbConnected) return res.status(503).json({ success: false, message: 'Database unavailable' });

    insertReportWithFallback(report, (err, insertId) => {
        if (err) {
            console.error('Error inserting report', err);
            return res.status(500).json({ success: false, message: 'Failed to save report' });
        }

        return res.json({ success: true, id: insertId });
    });
});

/* GET REPORTS */
app.get('/reports', (req, res) => {
    if (!dbConnected) return res.status(503).json({ success: false, message: 'Database unavailable' });

    const modernSql = 'SELECT reporter_name, report_date AS date, location, description, injury, vehicle_type AS vehicleType, photo, created_at AS submittedAt FROM accident_reports ORDER BY created_at DESC LIMIT 200';
    const legacySql = 'SELECT username AS reporter_name, report_date AS date, accident_location AS location, accident_description AS description, injury_details AS injury, vehicle_type AS vehicleType, photo, created_at AS submittedAt FROM accident_reports ORDER BY created_at DESC LIMIT 200';

    db.query(modernSql, (err, results) => {
        if (!err) return res.json({ success: true, reports: results });
        if (isSchemaMismatchError(err)) {
            db.query(legacySql, (err2, results2) => {
                if (!err2) return res.json({ success: true, reports: results2 });
                return res.json({ success: true, reports: [] });
            });
        } else {
            console.error('Error fetching reports:', err);
            return res.status(500).json({ success: false, message: 'Database error' });
        }
    });
});

app.delete('/reports', (req, res) => {
    if (!dbConnected) return res.status(503).json({ success: false, message: 'Database unavailable' });

    deleteAllReportsWithFallback((err, deletedCount) => {
        if (err) {
            console.error('Error deleting reports:', err);
            return res.status(500).json({ success: false, message: 'Failed to delete reports' });
        }

        return res.json({ success: true, deletedCount, message: 'All reports deleted successfully' });
    });
});

/* Health check */
app.get('/health', (req, res) => {
    res.json({ status: 'ok', dbConnected });
});

app.listen(3000, () =>
    console.log("Server running at http://localhost:3000")
);