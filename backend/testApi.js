const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const pool = require('./src/config/db');
const userService = require('./src/services/userService');

async function test() {
  try {
    const res = await userService.getUsers({ limit: 1 });
    console.log(JSON.stringify(res, null, 2));
  } finally {
    pool.end();
  }
}
test();
