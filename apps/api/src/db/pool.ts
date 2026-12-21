import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import {txStore,txConnection} from './tx';
dotenv.config();
const real = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'revere_clinic',
  waitForConnections: true, connectionLimit: 10, queueLimit: 0,
  connectTimeout: 8000, enableKeepAlive: true, keepAliveInitialDelay: 10000,
  timezone: '+00:00', charset: 'utf8mb4'
});
(real as any).pool.on('connection',(conn:any)=>{conn.query("SET time_zone='+00:00'");});
export const rawPool = real;

// Everything keeps calling pool.query. Inside a request that has started writing (db/tx.ts), the call goes to that
// request's own connection, so all of its changes are saved together or not at all.
const WRITES=/^\s*(insert|update|delete|replace)\b/i;
const routed=(method:'query'|'execute')=>(sql:any,params?:any)=>{
  const tx=txStore.getStore();
  if(tx?.dead)return Promise.reject(Object.assign(new Error('This took too long and was not saved. Please try again.'),{status:503}));
  if(!tx||tx.done)return (real as any)[method](sql,params);
  if(!tx.conn&&!WRITES.test(typeof sql==='string'?sql:String(sql?.sql||'')))return (real as any)[method](sql,params);
  return txConnection(tx,real).then((c:any)=>c[method](sql,params));
};
const query=routed('query'),execute=routed('execute');
export const pool: mysql.Pool = new Proxy(real,{get(t:any,k){
  if(k==='query')return query;if(k==='execute')return execute;
  const v=t[k];return typeof v==='function'?v.bind(t):v;}});
