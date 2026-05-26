import mysql from "mysql2/promise";

let pool: mysql.Pool | null = null;

export default function initDB() {
    if (!pool) {
        pool = mysql.createPool({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            charset: "utf8mb4",
            connectionLimit: 10
        });
    }
    return pool;
}