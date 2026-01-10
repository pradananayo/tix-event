const express = require('express');
const mysql = require('mysql2');
const bodyParser = require('body-parser');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors());
app.use(bodyParser.json());

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3001';
const EVENT_SERVICE_URL = process.env.EVENT_SERVICE_URL || 'http://localhost:3002';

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
    CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        event_id INT NOT NULL,
        qty INT NOT NULL,
        customer_name VARCHAR(255),
        customer_phone VARCHAR(20),
        payment_method VARCHAR(50),
        status VARCHAR(20) DEFAULT 'SUCCESS',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
`;

function connectWithRetry() {
    db.query(createTableQuery, (err) => {
        if (err) {
            console.error('❌ Database Order belum siap. Retrying...');
            setTimeout(connectWithRetry, 5000);
        } else {
            console.log('✅ Tabel Orders Siap (Update V2)!');
        }
    });
}
connectWithRetry();

// --- ROUTES ---

app.post('/orders', async (req, res) => {
    const { eventId, qty, customerName, customerPhone, paymentMethod } = req.body;
    
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: "No token provided" });

    try {
        const authResponse = await axios.get(`${AUTH_SERVICE_URL}/auth/verify`, {
            headers: { Authorization: authHeader }
        });
        if (!authResponse.data.auth) return res.status(401).json({ error: "Invalid Token" });
        const userId = authResponse.data.user.id;

        try {
            await axios.post(`${EVENT_SERVICE_URL}/events/${eventId}/reduce`, { qty });
        } catch (eventError) {
            if (eventError.response) {
                return res.status(400).json({ error: eventError.response.data.message });
            }
            return res.status(500).json({ error: "Event Service mati" });
        }

        const query = `INSERT INTO orders (user_id, event_id, qty, customer_name, customer_phone, payment_method) VALUES (?, ?, ?, ?, ?, ?)`;
        
        db.query(query, [userId, eventId, qty, customerName, customerPhone, paymentMethod], 
        (err, result) => {
            if (err) return res.status(500).json({ error: "Gagal simpan order" });
            res.status(201).json({ message: "Pembayaran Berhasil & Tiket Terbit!", orderId: result.insertId });
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Terjadi kesalahan sistem" });
    }
});

app.get('/orders', async (req, res) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ error: "No token" });

    try {
        const authResponse = await axios.get(`${AUTH_SERVICE_URL}/auth/verify`, {
            headers: { Authorization: authHeader }
        });
        const userId = authResponse.data.user.id;

        db.query('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [userId], (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    } catch (error) {
        res.status(401).json({ error: "Unauthorized" });
    }
});

app.listen(PORT, () => {
    console.log(`Order Service running on port ${PORT}`);
});