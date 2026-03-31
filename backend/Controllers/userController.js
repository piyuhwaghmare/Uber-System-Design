const client = require("../redis");
const io = require("../app");

const driverRouter = async (req, res) => {
  try {
    const { id, lat, lon, rating } = req.body;

    await client.sendCommand([
      "GEOADD",
      "drivers:geo",
      lon.toString(),
      lat.toString(),
      `driver_${id}`,
    ]);

    await client.sAdd("drivers:available", `driver_${id}`);

    await client.set(`driver:${id}:alive`, "1", { EX: 10 });

    await client.hSet(`driver:${id}`, {
      rating: (rating ?? 0).toString(),
    });

    res.json({ message: "Driver added" });
  } catch (error) {
    console.error("Error adding driver:", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

async function retryRide(rideId, lat, lon) {
  console.log(`Retry check for ride ${rideId}`);

  const ride = await client.hGetAll(`ride:${rideId}`);

  if(ride && ride.status == "ACCEPTED") {
    console.log(`Ride ${rideId} already accepted`);
    return;
  }

  if(ride.driver) {
    await client.del(`lock:${ride.driver}`);

    const id = ride.driver.split("_")[1];
    await client.set(`driver:${id}:cooldown`, "1", { EX: 5 });
  }

    console.log(`Retrying ride ${rideId}`);

    await findDriverAndAssign(lat, lon, rideId);
}

async function findDriverAndAssign(lat, lon, rideId) {
  let radius = 3;
  let maxRadius = 20;

  while(radius <= maxRadius) {
     
    const drivers = await client.sendCommand([
            "GEOSEARCH",
            "drivers:geo",
            "FROMLONLAT",
            lon.toString(),
            lat.toString(),
            "BYRADIUS",
            radius.toString(),
            "km",
            "WITHDIST",
            "ASC",
            "COUNT",
            "10",
      ]);

      let bestDriver = null;
      let bestScore = -Infinity;

      for(let [driver, dist] of drivers) {
            const isAvailable = await client.sIsMember(
                "drivers:available",
                driver
            );

            if(!isAvailable) continue;

            const id = driver.split("_")[1];
            const isAlive = await client.exists(`driver:${id}:alive`);

            if(!isAlive) {
              await client.sRem("drivers:available", driver);
              continue;
            };

            const isCooling = await client.exists(`driver:${id}:cooldown`);
            if (isCooling) continue;

            const rating = parseFloat(
                await client.hGet(`driver:${id}`, "rating")
            );

            const distance = parseFloat(dist);

            const score = (1 / distance) * 0.7 + rating * 0.3;

            if(score > bestScore) {
                bestScore = score;
                bestDriver = driver;
            }
        }

        if (bestDriver) {
            const lock = await client.set(
                `lock:${bestDriver}`,
                 rideId,
                { NX: true, EX: 25 }
            );

            if(!lock) {
                continue;
            }

            console.log(`Driver ${bestDriver} selected, waiting for response...`);

            await client.hSet(`ride:${rideId}`,{
                driver: bestDriver,
                status: "REQUESTED",
            });
            
            return bestDriver;
        }
      radius += 2;
      }
      console.log("No drivers found");
      return null;
}

const riderRouter = async (req, res) => {
  try {
    const { lat, lon } = req.body;

    const rideId = Date.now().toString();
    
    const driver = await findDriverAndAssign(lat, lon, rideId);

    if(!driver) {
      return res.json({ message: "No drivers available" });
    }
    
    setTimeout(() => {
        retryRide(rideId, lat, lon);
    }, 10000);

    return req.json({
      rideId,
      driver,
      message: "Driver found",
    })
    
  } catch (error) {
    console.error("Error requesting ride:", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

const acceptRouter = async (req, res) => {
  try {
    const { driverId, rideId } = req.body;

    const rideKey = `ride:${rideId}`;

    const rideData = await client.hGetAll(rideKey);

    if (!rideData || Object.keys(rideData).length === 0) {
      console.log("Ride not found");
      return res.status(404).json({ message: "Ride not found" });
    }

    if (rideData.status === "ACCEPTED") {
      console.log("Already accepted");
      return res.status(409).json({ message: "Ride already accepted" });
    }

    if (rideData.driver !== `driver_${driverId}`) {
      console.log("Wrong driver");
      return res.status(403).json({ message: "Unauthorized driver for this ride" });
    }

    await client.hSet(rideKey, {
      status: "ACCEPTED",
    });

    await client.set(`driver:${driverId}:busy`, "1");

    await client.sRem("drivers:available", `driver_${driverId}`);

    res.json({message : `Driver ${driverId} accepted ride ${rideId}`});
  } catch (error) {
    console.error("Error accepting ride:", error);
    res.status(500).json({ message: "Internal server error" });
  }
}

const heartbeat = async (req, res) => {
  try {
    const { driverId, lat, lon, rideId } = req.body;

    await client.sendCommand([
       "GEOADD",
       "drivers:geo",
       lon.toString(),
       lat.toString(),
       `driver_${driverId}`,
    ]);

    await client.set(`driver:${driverId}:alive`, "1", { EX: 10 });
    
    const isBusy = await client.exists(`driver:${driverId}:busy`);

    if (!isBusy) {
      await client.sAdd("drivers:available", `driver_${driverId}`);
    }

    if(rideId) {
      io.emit(`ride:${rideId}`, {
        driverId,
        lat,
        lon,
      });
    }

    res.json({ message: "Hearbeat updated" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Heartbeat error" });
  }
}

module.exports = {driverRouter, riderRouter, acceptRouter, heartbeat};