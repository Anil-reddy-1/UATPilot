const pkg = require("pg");
const config = require("./env.js");

const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

pool.on("connect", () => {
  console.log("connection pool established with the database");
});

module.exports = pool;
