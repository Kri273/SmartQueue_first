const prisma = require("../utils/prisma");
const bookingService = require("../services/bookingService");
const { readAvailabilityQuery, sendBookingError } = require("./bookingResponses");

const businessNotFound = { message: "Business page not found." };

function findBookingBusiness(slug) {
  return prisma.business.findUnique({
    where: { slug },
    select: { id: true, timezone: true },
  });
}

async function getBusinessPage(req, res) {
  try {
    const business = await prisma.business.findUnique({
      where: { slug: req.params.slug },
      select: {
        id: true,
        name: true,
        slug: true,
        timezone: true,
        currency: true,
        description: true,
        heroWelcome: true,
        heroTitle: true,
        address: true,
        contactPhone: true,
        contactEmail: true,
        logoImageUrl: true,
        coverImageUrl: true,
        galleryImageUrls: true,
        primaryColor: true,
        accentColor: true,
      },
    });

    if (!business) {
      return res.status(404).json(businessNotFound);
    }

    const [services, employees] = await Promise.all([
      prisma.service.findMany({
        where: {
          businessId: business.id,
          isActive: true,
          isDeleted: false,
          employeeServices: {
            some: { employee: { isActive: true, isDeleted: false } },
          },
        },
        select: {
          id: true,
          name: true,
          description: true,
          durationMinutes: true,
          price: true,
          bookingAssignmentMode: true,
          employeeServices: {
            where: { employee: { isActive: true, isDeleted: false } },
            select: { employee: { select: { id: true, name: true } } },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.employee.findMany({
        where: {
          businessId: business.id,
          isActive: true,
          isDeleted: false,
          employeeServices: {
            some: { service: { isActive: true, isDeleted: false } },
          },
        },
        select: {
          id: true,
          name: true,
          description: true,
          profileImageUrl: true,
          employeeServices: {
            where: { service: { isActive: true, isDeleted: false } },
            select: { serviceId: true },
          },
        },
        orderBy: { name: "asc" },
      }),
    ]);

    return res.json({ business, services, employees });
  } catch (error) {
    console.error("Load public business page error:", error);
    return res.status(500).json({ message: "Could not load this business page." });
  }
}

async function getAvailability(req, res) {
  try {
    const query = readAvailabilityQuery(req.query, { allowAutoAssignment: true });
    const business = await findBookingBusiness(req.params.slug);
    if (!business) return res.status(404).json(businessNotFound);

    const slots = await bookingService.listAvailability(business, query, { isPublic: true });
    return res.json({ slots });
  } catch (error) {
    return sendBookingError(res, error, "Load public booking availability error:", "Could not load available booking times.");
  }
}

async function getNextAvailableDate(req, res) {
  try {
    const query = readAvailabilityQuery(req.query, { allowAutoAssignment: true });
    const business = await findBookingBusiness(req.params.slug);
    if (!business) return res.status(404).json(businessNotFound);

    const date = await bookingService.findNextAvailableDate(business, query);
    return res.json({ date });
  } catch (error) {
    return sendBookingError(res, error, "Find next public booking date error:", "Could not find the next available date.");
  }
}

async function createBooking(req, res) {
  try {
    const business = await findBookingBusiness(req.params.slug);
    if (!business) return res.status(404).json(businessNotFound);

    const booking = await bookingService.createBooking(business, req.body, { isPublic: true });
    return res.status(201).json({ booking });
  } catch (error) {
    return sendBookingError(res, error, "Create public booking error:", "Could not create the booking.");
  }
}

module.exports = {
  createBooking,
  getAvailability,
  getBusinessPage,
  getNextAvailableDate,
};
