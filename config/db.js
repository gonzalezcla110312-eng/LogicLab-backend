
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { initializeSchemaIfNeeded } from './schema-init.js';

dotenv.config();

// Activar SSL para conexiones a Azure
const useSSL = process.env.DB_SSL === 'true';

// Configuración del pool de conexiones
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'logiclab',
  port: Number(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',

  ...(useSSL ? {
    ssl: {
      rejectUnauthorized: true
    }
  } : {})
});

const initializeDatabase = async () => {
  try {
    const conexion = await pool.getConnection();

    console.log('✓ Conexión a MySQL exitosa');
    console.log('✓ Servidor:', process.env.DB_HOST);
    console.log('✓ Base de datos:', process.env.DB_NAME);
    console.log('✓ SSL:', useSSL ? 'Activado' : 'Desactivado');

    conexion.release();

    await initializeSchemaIfNeeded(pool);

  } catch (error) {
    console.error('✗ Error al conectar a MySQL:', error.message);
    throw error;
  }
};

export const dbReady = initializeDatabase();

export default pool;
