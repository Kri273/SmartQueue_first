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

if (require.main === module) {
  const server = app.listen(port, () => {
    console.log(`SmartQueue server running on port ${server.address().port}`);
  });
}

module.exports = app;
