const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

// Database setup
const db = new sqlite3.Database('./leave_management.db', (err) => {
    if (err) {
        console.error(err.message);
    }
    console.log('Connected to the SQLite database.');
});

// Initialize database tables
const initDb = () => {
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS employees (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            department TEXT NOT NULL,
            joining_date TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS leave_balance (
            employee_id TEXT PRIMARY KEY,
            vacation_days INTEGER DEFAULT 24,
            sick_days INTEGER DEFAULT 12,
            personal_days INTEGER DEFAULT 5,
            FOREIGN KEY (employee_id) REFERENCES employees(id)
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS leave_requests (
            id TEXT PRIMARY KEY,
            employee_id TEXT NOT NULL,
            employee_name TEXT NOT NULL,
            department TEXT NOT NULL,
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            leave_type TEXT NOT NULL,
            status TEXT DEFAULT 'pending',
            reason TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (employee_id) REFERENCES employees(id)
        )`);
    });
};

// Initialize the database
initDb();

// API Routes
// Employee management
app.post('/api/employees', (req, res) => {
    const { name, email, department, joining_date } = req.body;
    const id = uuidv4();
    
    db.run(
        'INSERT INTO employees (id, name, email, department, joining_date) VALUES (?, ?, ?, ?, ?)',
        [id, name, email, department, joining_date],
        function(err) {
            if (err) {
                return res.status(400).json({ error: err.message });
            }
            
            // Initialize leave balance for the new employee
            db.run(
                'INSERT INTO leave_balance (employee_id) VALUES (?)',
                [id],
                function(err) {
                    if (err) {
                        console.error('Error initializing leave balance:', err);
                    }
                }
            );
            
            res.json({ id, name, email, department, joining_date });
        }
    );
});

app.get('/api/employees', (req, res) => {
    db.all('SELECT * FROM employees', [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// Leave management
app.post('/api/leaves', (req, res) => {
    const { employee_id, start_date, end_date, leave_type, reason } = req.body;
    
    // Validate dates
    const start = new Date(start_date);
    const end = new Date(end_date);
    
    if (start > end) {
        return res.status(400).json({ error: 'End date must be after start date' });
    }
    
    // Get employee details
    db.get('SELECT name, department FROM employees WHERE id = ?', [employee_id], (err, employee) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        
        if (!employee) {
            return res.status(404).json({ error: 'Employee not found' });
        }
        
        const leave = {
            id: uuidv4(),
            employee_id,
            employee_name: employee.name,
            department: employee.department,
            start_date: start.toISOString(),
            end_date: end.toISOString(),
            leave_type,
            status: 'pending',
            reason
        };
        
        db.run(
            `INSERT INTO leave_requests 
            (id, employee_id, employee_name, department, start_date, end_date, leave_type, status, reason) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            Object.values(leave),
            function(err) {
                if (err) {
                    return res.status(400).json({ error: err.message });
                }
                res.json(leave);
            }
        );
    });
});

app.get('/api/leaves', (req, res) => {
    db.all('SELECT * FROM leave_requests', [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

app.patch('/api/leaves/:id', (req, res) => {
    const { status } = req.body;
    const { id } = req.params;
    
    db.run(
        'UPDATE leave_requests SET status = ? WHERE id = ?',
        [status, id],
        function(err) {
            if (err) {
                return res.status(400).json({ error: err.message });
            }
            res.json({ id, status });
        }
    );
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
