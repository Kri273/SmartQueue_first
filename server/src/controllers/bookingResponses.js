const { BookingError } = require("../services/bookingService");
const { isUuid } = require("../utils/identifiers");

function readAvailabilityResources({ employeeId, serviceId }) {
  if (!isUuid(employeeId) || !isUuid(serviceId)) {
    throw new BookingError(400, "Choose an employee, service, and date.");
  }
  return { employeeId, serviceId };
}

function readAvailabilityQuery(query) {
  if (typeof query.date !== "string") {
    throw new BookingError(400, "Choose an employee, service, and date.");
  }
  return { ...readAvailabilityResources(query), date: query.date };
}

function sendBookingError(res, error, logMessage, message) {
  if (error instanceof BookingError) {
    return res.status(error.status).json({ message: error.message });
  }

  console.error(logMessage, error);
  return res.status(500).json({ message });
}

module.exports = { readAvailabilityQuery, readAvailabilityResources, sendBookingError };
