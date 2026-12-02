const { BookingError } = require("../services/bookingService");

function readAvailabilityQuery({ employeeId, serviceId, date }) {
  if (
    typeof employeeId !== "string" ||
    typeof serviceId !== "string" ||
    typeof date !== "string"
  ) {
    throw new BookingError(400, "Choose an employee, service, and date.");
  }

  return { employeeId, serviceId, date };
}

function sendBookingError(res, error, logMessage, message) {
  if (error instanceof BookingError) {
    return res.status(error.status).json({ message: error.message });
  }

  console.error(logMessage, error);
  return res.status(500).json({ message });
}

module.exports = { readAvailabilityQuery, sendBookingError };
