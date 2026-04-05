const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

(async () => {
  try {
    const sqlPath = path.resolve(__dirname, '..', 'db', 'create_accirepp_db.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    const conn = await mysql.createConnection({
      host: 'localhost',
      user: 'root',
      password: '',
      multipleStatements: true
    });

    console.log('Connected to MySQL as root. Running SQL script...');
    await conn.query(sql);
    console.log('Database `accirepp_db` created/initialized successfully.');
    await conn.end();
  } catch (err) {
    console.error('Error initializing database:', err.message || err);
    process.exit(1);
  }
})();
