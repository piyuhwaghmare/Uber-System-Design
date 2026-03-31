const axios = require("axios");

async function test() {
  const requests = [];

  for (let i = 0; i < 5; i++) {
    requests.push(
      axios.post("http://localhost:5000/api/request-ride", {
        lat: 12.9716,
        lon: 77.5946,
      })
    );
  }

  const results = await Promise.all(requests);

  results.forEach((res, i) => {
    console.log(`User ${i + 1}:`, res.data);
  });
}

test();