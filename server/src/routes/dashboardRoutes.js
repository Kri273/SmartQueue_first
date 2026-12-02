const express = require("express");

const authMiddleware = require("../middleware/authMiddleware");
const dashboardController = require("../controllers/dashboardController");
const dashboardBookingController = require("../controllers/dashboardBookingController");

const router = express.Router();

router.use(authMiddleware);

router.get("/", dashboardController.getWorkspace);
router.patch("/profile", dashboardController.updateProfile);
router.get("/availability", dashboardBookingController.getAvailability);
router.put("/public-page", dashboardController.updatePublicPage);
router.post("/employees", dashboardController.createEmployee);
router.patch("/employees/:employeeId", dashboardController.updateEmployee);
router.delete("/employees/:employeeId", dashboardController.deleteEmployee);
router.put(
  "/employees/:employeeId/working-hours",
  dashboardController.saveWorkingHours,
);
router.post("/services", dashboardController.createService);
router.patch("/services/:serviceId", dashboardController.updateService);
router.delete("/services/:serviceId", dashboardController.deleteService);
router.post("/bookings", dashboardBookingController.createBooking);
router.patch("/bookings/:bookingId", dashboardBookingController.updateBooking);

module.exports = router;
