const axios = require("axios");

const driverId = 3;
const rideId="123456789";

setInterval(async () => {
  try {
    await axios.post("http://localhost:8000/api/heartbeat", {
      driverId,
      lat: 12.9716 + Math.random() * 0.001,
      lon: 77.5946 + Math.random() * 0.001,
      rideId,
    });

    console.log(`Driver ${driverId} heartbeat sent`);

  } catch (err) {
    console.log("Heartbeat error");
  }
}, 3000);