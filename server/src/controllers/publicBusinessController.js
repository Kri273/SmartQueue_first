const prisma = require("../utils/prisma");
const dashboardController = require("./dashboardController");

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
      return res.status(404).json({ message: "Business page not found." });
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

module.exports = {
  createBooking: dashboardController.createPublicBooking,
  getAvailability: dashboardController.getPublicAvailability,
  getBusinessPage,
};
