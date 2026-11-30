const pkg = require("pg");
const config = require("./env.js");

const { Pool } = pkg;

const isLocalDb =
  !process.env.DATABASE_URL ||
  /(@(localhost|127\.0\.0\.1|db)[:/])|sslmode=disable/i.test(process.env.DATABASE_URL);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocalDb ? false : { rejectUnauthorized: false },
});

pool.on("connect", () => {
  console.log("connection pool established with the database");
});

module.exports = pool;
