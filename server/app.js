const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { readServerConfig } = require("./src/config/env");
const { port } = readServerConfig();
const routes = require("./src/routes");

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: "256kb" }));

// Routes
app.use("/api", routes);

app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Send valid JSON data." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ message: "The request is too large." });
  }
  return next(error);
});

if (require.main === module) {
  const { startBookingRetention } = require("./src/services/bookingRetention");
  const server = app.listen(port, () => {
    console.log(`SmartQueue server running on port ${server.address().port}`);
    server.once("close", startBookingRetention());
  });
}

module.exports = app;
