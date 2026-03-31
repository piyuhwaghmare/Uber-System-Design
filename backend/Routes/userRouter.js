const express = require('express')
const {driverRouter, riderRouter, acceptRouter, heartbeat} = require('../Controllers/userController')

const router = express.Router();

router.post("/add-driver", driverRouter);

router.post("/request-ride", riderRouter);

router.post("/accept-ride", acceptRouter);

router.post("/heartbeat", heartbeat);

module.exports = router;