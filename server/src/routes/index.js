const express = require("express");
const prisma = require("../utils/prisma");

const router = express.Router();

const authRoutes = require("./authRoutes");
const dashboardRoutes = require("./dashboardRoutes");
const publicRoutes = require("./publicRoutes");

router.get("/", (req, res) => {
  res.json({ message: "Welcome to SmartQueue API!" });
});

router.get("/health/database", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ database: "connected" });
  } catch (error) {
    res.status(503).json({
      database: "disconnected",
      error: "Could not connect to PostgreSQL",
    });
  }
});

router.use("/auth", authRoutes);
router.use("/public", publicRoutes);
router.use("/dashboard", dashboardRoutes);

module.exports = router;
