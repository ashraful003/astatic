import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();
export const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'revere_clinic',
  waitForConnections: true, connectionLimit: 10, queueLimit: 0,
  connectTimeout: 8000, enableKeepAlive: true, keepAliveInitialDelay: 10000,
  timezone: '+00:00', charset: 'utf8mb4'
});
(pool as any).pool.on('connection',(conn:any)=>{conn.query("SET time_zone='+00:00'");});
