const express = require('express');
const mysql = require('mysql2');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3001;
const SECRET_KEY = process.env.JWT_SECRET || 'secret';

app.use(cors());
app.use(bodyParser.json());

const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

const createTableQuery = `
    CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255),
        email VARCHAR(255) UNIQUE,
        password VARCHAR(255)
    )
`;

function connectWithRetry() {
    db.query(createTableQuery, (err) => {
        if (err) {
            console.error('❌ Database belum siap. Mencoba lagi dalam 5 detik...');
                setTimeout(connectWithRetry, 5000);
        } else {
            console.log('✅ Koneksi Database Berhasil & Tabel Users Siap!');
        }
    });
}

connectWithRetry();

app.post('/auth/register', (req, res) => {
    const { name, email, password } = req.body;
    const hashedPassword = bcrypt.hashSync(password, 8);

    db.query('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', 
    [name, email, hashedPassword], 
    (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ message: "User registered!" });
    });
});

app.post('/auth/login', (req, res) => {
    const { email, password } = req.body;

    db.query('SELECT * FROM users WHERE email = ?', [email], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        if (results.length === 0) return res.status(404).json({ error: "User not found" });

        const user = results[0];
        const passwordIsValid = bcrypt.compareSync(password, user.password);

        if (!passwordIsValid) return res.status(401).json({ token: null, error: "Invalid Password" });

        const token = jwt.sign({ id: user.id, email: user.email }, SECRET_KEY, {
            expiresIn: 86400 
        });

        res.status(200).json({ auth: true, token: token, user: { id: user.id, name: user.name } });
    });
});

app.get('/auth/verify', (req, res) => {
    const token = req.headers['authorization'];
    if (!token) return res.status(403).json({ auth: false, message: 'No token provided.' });

    const bearer = token.split(' '); 
    const tokenValue = bearer[1];

    jwt.verify(tokenValue, SECRET_KEY, (err, decoded) => {
        if (err) return res.status(500).json({ auth: false, message: 'Failed to authenticate token.' });
        res.status(200).json({ auth: true, user: decoded });
    });
});

app.listen(PORT, () => {
    console.log(`Auth Service running on port ${PORT}`);
});