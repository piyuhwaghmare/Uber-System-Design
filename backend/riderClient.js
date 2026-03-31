const io = require("socket.io-client");

const socket = io("http://localhost:8000");

const rideId = "123456789";

socket.emit("joinRide", rideId);

socket.on(`ride:${rideId}`, (data) => {
  console.log("🚗 Driver Location Update:", data);
});