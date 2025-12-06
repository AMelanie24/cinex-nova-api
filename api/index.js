const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 8080;

// CORS configurado para permitir tu frontend en InfinityFree
const allowedOrigins = [
    'http://localhost:3000',
    'https://cinexnova-starlight.wuaze.com',
    'http://cinexnova-starlight.wuaze.com', // Por si usa HTTP
    process.env.FRONTEND_URL // También puedes configurarlo como variable de entorno
].filter(Boolean);

app.use(cors({
    origin: function(origin, callback) {
        // Permitir requests sin origin (como Postman) o de orígenes permitidos
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(null, true); // En producción puedes cambiar a: callback(new Error('CORS no permitido'))
        }
    },
    credentials: true
}));
app.use(express.json());

// Conexión a BD de InfinityFree
const pool = mysql.createPool({
    host: process.env.DB_HOST || 'sql100.infinityfree.com',
    user: process.env.DB_USER || 'if0_40584179',
    password: process.env.DB_PASSWORD || 'Skrillex2422',
    database: process.env.DB_NAME || 'if0_40584179_cinecito',
    port: process.env.DB_PORT || 3306
});

// GET /api/movies (PARA LA CARTELERA)
app.get('/api/movies', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM movies');
        res.json(rows);
    } catch (err) {
        console.error('Error en GET /api/movies:', err);
        res.status(500).json({ message: 'Error al obtener películas.' });
    }
});

// GET /api/movies/:id (DETALLES DE UNA PELÍCULA)
app.get('/api/movies/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await pool.query('SELECT * FROM movies WHERE id = ?', [id]);

        if (rows.length === 0) {
            return res.status(404).json({ message: 'Película no encontrada.' });
        }

        res.json(rows[0]);
    } catch (err) {
        console.error('Error en GET /api/movies/:id:', err);
        res.status(500).json({ message: 'Error al obtener la película.' });
    }
});

// POST /api/movies (CREAR NUEVA PELÍCULA - ADMIN)
app.post('/api/movies', async (req, res) => {
    try {
        const { title, description, genre, duration, release_date, poster_url, trailer_url } = req.body;

        if (!title) {
            return res.status(400).json({ message: 'El título es obligatorio.' });
        }

        const [result] = await pool.query(
            'INSERT INTO movies (title, description, genre, duration, release_date, poster_url, trailer_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [title, description || null, genre || null, duration || null, release_date || null, poster_url || null, trailer_url || null]
        );

        res.status(201).json({
            message: 'Película creada exitosamente.',
            id: result.insertId
        });
    } catch (err) {
        console.error('Error en POST /api/movies:', err);
        res.status(500).json({ message: 'Error al crear la película.' });
    }
});

// PUT /api/movies/:id (ACTUALIZAR PELÍCULA - ADMIN)
app.put('/api/movies/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, genre, duration, release_date, poster_url, trailer_url } = req.body;

        const [result] = await pool.query(
            'UPDATE movies SET title = ?, description = ?, genre = ?, duration = ?, release_date = ?, poster_url = ?, trailer_url = ? WHERE id = ?',
            [title, description, genre, duration, release_date, poster_url, trailer_url, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Película no encontrada.' });
        }

        res.json({ message: 'Película actualizada exitosamente.' });
    } catch (err) {
        console.error('Error en PUT /api/movies/:id:', err);
        res.status(500).json({ message: 'Error al actualizar la película.' });
    }
});

// DELETE /api/movies/:id (ELIMINAR PELÍCULA - ADMIN)
app.delete('/api/movies/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const [result] = await pool.query('DELETE FROM movies WHERE id = ?', [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Película no encontrada.' });
        }

        res.json({ message: 'Película eliminada exitosamente.' });
    } catch (err) {
        console.error('Error en DELETE /api/movies/:id:', err);
        res.status(500).json({ message: 'Error al eliminar la película.' });
    }
});

// POST /api/login (LOGIN con Normalización de Rol)
app.post('/api/login', async (req, res) => {
    try {
        let { email, password, role } = req.body;

        // Limpiar espacios y normalizar minúsculas al recibir los datos
        email = email ? email.trim().toLowerCase() : null;
        password = password ? password.trim() : null;
        role = role ? role.trim().toLowerCase() : null;

        if (!email || !password || !role) {
            return res.status(400).json({ message: 'Faltan datos.' });
        }

        // Buscamos SOLO por email 
        const [rows] = await pool.query(
            'SELECT id, email, password_hash, role FROM users WHERE email = ?', 
            [email] 
        );

        if (rows.length === 0) {
            return res.status(401).json({ message: 'Credenciales incorrectas: Usuario no encontrado.' }); 
        }

        const user = rows[0];

        // 1. VALIDACIÓN DE CONTRASEÑA 
        if (user.password_hash.trim() !== password) { 
            return res.status(401).json({ message: 'Credenciales incorrectas: Contraseña falló.' });
        }
        
        // 2. Normalización de Rol para el Frontend (Output)
        let frontendRole = 'customer'; 
        if (user.role === 'admin') {
            frontendRole = 'admin';
        } else if (user.role === 'staff') {
            frontendRole = 'customer';
        } else if (user.role === 'vendedor') { 
            frontendRole = 'seller'; 
        } else if (user.role === 'consultor') {
            frontendRole = 'consultant';
        }

        res.json({
            ok: true,
            message: 'Inicio de sesión correcto',
            user: {
                id: user.id,
                email: user.email,
                role: frontendRole 
            }
        });
    } catch (err) {
        console.error('Error en /api/login:', err);
        res.status(500).json({ message: 'Error en el servidor.' });
    }
});

// RUTAS DE INICIO (TEST)
app.get('/', (req, res) => {
    res.send('Servidor Node.js corriendo. Usa la ruta /api para endpoints.');
});

app.get('/api', (req, res) => {
    res.send('API de Cinex Nova funcionando ✅');
});


// INICIO DEL SERVIDOR
app.listen(PORT, () => { // Quitamos el 0.0.0.0
    console.log(`API escuchando en http://localhost:${PORT}`);
});