const { BookingError } = require("../services/bookingService");
const { isUuid } = require("../utils/identifiers");

function readAvailabilityResources({ employeeId, serviceId, assignment },{ allowAutoAssignment = false } = {},) {
  if (!isUuid(serviceId)) {
    throw new BookingError(400, "Choose a valid service.");
  }

  if (assignment === "auto" && allowAutoAssignment && employeeId === undefined) {
    return { serviceId, assignment };
  }

  if (assignment !== undefined || !isUuid(employeeId)) {
    throw new BookingError(400, "Choose a valid employee or automatic assignment.");
  }

  return { employeeId, serviceId };
}

function readAvailabilityQuery(query, options) {
  if (typeof query.date !== "string") {
    throw new BookingError(400, "Choose a date.");
  }

  return { ...readAvailabilityResources(query, options), date: query.date };
}

function sendBookingError(res, error, logMessage, message) {
  if (error instanceof BookingError) {
    return res.status(error.status).json({ message: error.message });
  }

  console.error(logMessage, error);
  return res.status(500).json({ message });
}

module.exports = { readAvailabilityQuery, readAvailabilityResources, sendBookingError };
