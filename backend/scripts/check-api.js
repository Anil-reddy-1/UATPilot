const fetch = require('node-fetch');

// If node-fetch isn't available, we'll just use http module, but backend should have node-fetch or axios or we can just use native fetch if node 18+
async function test() {
  try {
    const res = await fetch('http://localhost:5000/api/users?role=business_user&limit=100', {
      headers: {
        'Content-Type': 'application/json'
        // wait, the endpoint requires authentication!
      }
    });
    console.log(res.status, await res.text());
  } catch(e) {
    console.error(e);
  }
}
test();
