require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const userService = require('../src/services/userService');

async function check() {
  try {
    const res = await userService.getUsers({ role: 'business_user', limit: 100 });
    console.log(JSON.stringify(res, null, 2));
  } catch(e) {
    console.error(e);
  }
}
check();
