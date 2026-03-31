const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv')
dotenv.config()
const client = require("./redis");
const userRouter = require("./Routes/userRouter");
const http = require("http");
const { Server } = require("socket.io");

const PORT = process.env.PORT || 8000;

const app = express();
app.use(express.json());

app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
   cors: {
    origin: "*",
   },
});

const riders = {};

io.on("connection", (socket) => {
   console.log("User connected:", socket.id);

   socket.on("joinRide", (rideId) => {
    riders[rideId] = socket.id;
   });

   socket.on("disconnect", () => {
    console.log("User disconnected");
   });
});

app.use('/api', userRouter);

async function start() {
  await client.connect();
  console.log("Redis connected");
}

start();

module.exports.io = io;

app.listen(PORT, () => {
    console.log(`Server is running on PORT ${process.env.PORT}`)
});

