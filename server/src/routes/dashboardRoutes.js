const express = require("express");

const authMiddleware = require("../middleware/authMiddleware");
const dashboardController = require("../controllers/dashboardController");
const dashboardBookingController = require("../controllers/dashboardBookingController");
const { isUuid } = require("../utils/identifiers");

const router = express.Router();

router.use(authMiddleware);

router.use((req, res, next) => {
  const businessId = req.method === "GET" ? req.query.businessId : req.body?.businessId;
  if (businessId != null && businessId !== "" && !isUuid(businessId)) {
    return res.status(400).json({ message: "Choose a valid workspace." });
  }
  return next();
});

for (const name of ["employeeId", "serviceId", "bookingId"]) {
  router.param(name, (req, res, next, value) => {
    if (!isUuid(value)) return res.status(400).json({ message: "Choose a valid record." });
    return next();
  });
}

router.get("/", dashboardController.getWorkspace);
router.patch("/profile", dashboardController.updateProfile);
router.get("/availability", dashboardBookingController.getAvailability);
router.get("/availability/dates", dashboardBookingController.getAvailableDates);
router.put("/public-page", dashboardController.updatePublicPage);
router.patch("/business", dashboardController.updateBusiness)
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
