const bookingService = require("../services/bookingService");
const { findWorkspaceMembership } = require("../services/workspaceAccess");
const { readAvailabilityQuery, sendBookingError } = require("./bookingResponses");

const workspaceNotFound = { message: "Workspace not found for this account." };

async function getAvailability(req, res) {
  try {
    const membership = await findWorkspaceMembership(req.userId, req.query.businessId);
    if (!membership) return res.status(404).json(workspaceNotFound);

    const query = readAvailabilityQuery(req.query);
    const slots = await bookingService.listAvailability(membership.business, query);
    return res.json({ slots });
  } catch (error) {
    return sendBookingError(res, error, "Load booking availability error:", "Could not load available booking times.");
  }
}

async function createBooking(req, res) {
  try {
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) return res.status(404).json(workspaceNotFound);

    const booking = await bookingService.createBooking(membership.business, req.body);
    return res.status(201).json({ booking });
  } catch (error) {
    return sendBookingError(res, error, "Create dashboard booking error:", "Could not create the booking.");
  }
}

async function updateBooking(req, res) {
  try {
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) return res.status(404).json(workspaceNotFound);

    const booking = await bookingService.updateBookingStatus(
      membership.businessId,
      req.params.bookingId,
      req.body?.status,
    );
    return res.json({ booking });
  } catch (error) {
    return sendBookingError(res, error, "Update booking error:", "Could not update the booking.");
  }
}

module.exports = { createBooking, getAvailability, updateBooking };
