const express = require("express");
const publicBusinessController = require("../controllers/publicBusinessController");

const router = express.Router();

router.get("/businesses/:slug", publicBusinessController.getBusinessPage);
router.get(
  "/businesses/:slug/availability",
  publicBusinessController.getAvailability,
);
router.get(
  "/businesses/:slug/availability/next",
  publicBusinessController.getNextAvailableDate,
);
router.post(
  "/businesses/:slug/bookings",
  publicBusinessController.createBooking,
);

module.exports = router;
