const express = require('express');
const mysql = require('mysql2');
const bodyParser = require('body-parser');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3002;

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
    CREATE TABLE IF NOT EXISTS events (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255),
        category VARCHAR(50), 
        date DATE,
        price DECIMAL(10,2),
        stock INT
    )
`;

function connectWithRetry() {
    db.query(createTableQuery, (err) => {
        if (err) {
            console.error('❌ Database Event belum siap. Retrying...');
            setTimeout(connectWithRetry, 5000);
        } else {
            console.log('✅ Tabel Events Siap (v2 with Category)!');
            seedData();
        }
    });
}

function seedData() {
    db.query('SELECT * FROM events', (err, results) => {
        if (results.length === 0) {
            const sql = `INSERT INTO events (name, category, date, price, stock) VALUES ?`;
            const values = [
                ['Coldplay Music of Spheres', 'Konser', '2025-11-15', 3500000, 50],
                ['Seminar Nasional AI 2025', 'Seminar', '2025-12-01', 75000, 100],
                ['Sheila On 7 - Tunggu Aku', 'Konser', '2025-10-20', 450000, 20],
                ['Workshop Coding Docker K8s', 'Seminar', '2025-09-15', 150000, 30],
                ['Java Jazz Festival', 'Konser', '2026-01-10', 1200000, 200],
                ['Startup Bootcamp 101', 'Seminar', '2025-08-05', 0, 500],
                ['Taylor Swift - The Eras Tour', 'Konser', '2026-03-03', 5000000, 5],
                ['Dewa 19 Reunion', 'Konser', '2025-12-31', 750000, 150],
                ['Tech Talk: Future of Cloud', 'Seminar', '2025-11-20', 50000, 80],
                ['Festival Koplo Indonesia', 'Konser', '2025-09-09', 100000, 300]
            ];

            db.query(sql, [values], (err) => {
                if(err) console.error(err);
                else console.log("🌱 10 Data Dummy Berhasil Dibuat!");
            });
        }
    });
}

connectWithRetry();


app.get('/events', (req, res) => {
    const { category } = req.query; 

    let sql = 'SELECT * FROM events';
    let params = [];

    if (category && category !== 'ALL') {
        sql += ' WHERE category = ?';
        params.push(category);
    }

    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

app.get('/events/:id', (req, res) => {
    db.query('SELECT * FROM events WHERE id = ?', [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: 'Event not found' });
        res.json(results[0]);
    });
});

app.post('/events/:id/reduce', (req, res) => {
    const eventId = req.params.id;
    const { qty } = req.body;

    db.query('SELECT stock FROM events WHERE id = ?', [eventId], (err, results) => {
        if (err) return res.status(500).json({ error: "Database error" });
        if (results.length === 0) return res.status(404).json({ error: "Event not found" });

        const currentStock = results[0].stock;
        if (currentStock < qty) return res.status(400).json({ success: false, message: "Stok habis!" });

        db.query('UPDATE events SET stock = stock - ? WHERE id = ?', [qty, eventId], (updateErr) => {
            if (updateErr) return res.status(500).json({ error: "Gagal update stok" });
            res.json({ success: true, message: "Stok dikurangi" });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Event Service running on port ${PORT}`);
});