const prisma = require("../utils/prisma");
const {
  getAvailableSlots,
  getBusinessDayBounds,
  getLocalDateValue,
} = require("../utils/availability");

const activeBookingStatuses = ["PENDING", "CONFIRMED"];
const bookingOverlapMessage = "This employee already has a booking at that time.";
const allowedServiceColors = new Set([
  "#2663eb",
  "#216b53",
  "#6553a3",
  "#c66b27",
  "#d54f67",
  "#078a8c",
  "#7b5b3e",
  "#bf4a9b",
  "#688a2f",
  "#58677f",
  "#d18b16",
  "#3c78a8",
]);
const allowedBookingStatuses = new Set([
  "PENDING",
  "CONFIRMED",
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isBookingOverlap(error) {
  return (
    error.code === "23P01" ||
    error.meta?.code === "23P01" ||
    error.meta?.driverAdapterError?.cause?.originalCode === "23P01"
  );
}

function parseDate(value) {
  if (typeof value !== "string" || !value.trim()) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseTime(value) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return null;
  }

  const [hours, minutes] = value.split(":").map(Number);
  return new Date(Date.UTC(1970, 0, 1, hours, minutes));
}

async function findMembership(userId, requestedBusinessId) {
  const where = { userId };
  if (requestedBusinessId) where.businessId = requestedBusinessId;

  return prisma.businessMember.findFirst({
    where,
    include: { business: true },
    orderBy: { createdAt: "asc" },
  });
}

async function getWorkspace(req, res) {
  try {
    const membership = await findMembership(req.userId, req.query.businessId);

    if (!membership) {
      return res.status(404).json({
        message: "Workspace not found for this account.",
      });
    }

    const from = parseDate(req.query.from);
    const to = parseDate(req.query.to);

    if (
      !from ||
      !to ||
      from >= to ||
      to.getTime() - from.getTime() > 31 * 24 * 60 * 60 * 1000
    ) {
      return res.status(400).json({
        message: "Choose a valid date range of 31 days or less.",
      });
    }

    const [
      employees,
      services,
      bookings,
      waitingList,
      recentBookings,
      user,
    ] = await Promise.all([
      prisma.employee.findMany({
        where: { businessId: membership.businessId, isDeleted: false },
        include: { workingHours: true },
        orderBy: { name: "asc" },
      }),
      prisma.service.findMany({
        where: { businessId: membership.businessId, isDeleted: false },
        include: {
          employeeServices: {
            include: { employee: { select: { id: true, name: true, isActive: true } } },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.booking.findMany({
        where: {
          businessId: membership.businessId,
          startAt: { lt: to },
          endAt: { gt: from },
        },
        include: {
          customer: { select: { id: true, name: true, email: true, phone: true } },
          employee: { select: { id: true, name: true } },
          service: { select: { color: true } },
        },
        orderBy: { startAt: "asc" },
      }),
      prisma.waitlistEntry.findMany({
        where: {
          businessId: membership.businessId,
          status: "WAITING",
        },
        include: {
          customer: { select: { id: true, name: true } },
          service: { select: { id: true, name: true } },
          employee: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 10,
      }),
      prisma.booking.findMany({
        where: {
          businessId: membership.businessId,
          createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
        include: {
          customer: { select: { id: true, name: true, email: true, phone: true } },
          employee: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.user.findUnique({
        where: { id: req.userId },
        select: { id: true, name: true, email: true },
      }),
    ]);

    return res.json({
      user,
      membership: { role: membership.role },
      business: {
        id: membership.business.id,
        name: membership.business.name,
        slug: membership.business.slug,
        timezone: membership.business.timezone,
        currency: membership.business.currency,
        description: membership.business.description,
        heroWelcome: membership.business.heroWelcome,
        heroTitle: membership.business.heroTitle,
        address: membership.business.address,
        contactPhone: membership.business.contactPhone,
        contactEmail: membership.business.contactEmail,
        logoImageUrl: membership.business.logoImageUrl,
        coverImageUrl: membership.business.coverImageUrl,
        galleryImageUrls: membership.business.galleryImageUrls,
        primaryColor: membership.business.primaryColor,
        accentColor: membership.business.accentColor,
      },
      employees,
      services,
      bookings,
      recentBookings,
      waitingList,
    });
  } catch (error) {
    console.error("Load dashboard error:", error);
    return res.status(500).json({ message: "Could not load the workspace." });
  }
}

async function findAvailabilitySlots({
  businessId,
  timezone,
  employeeId,
  serviceId,
  date,
}) {
  const dayBounds = getBusinessDayBounds(date, timezone);
  const [employee, service] = await Promise.all([
    prisma.employee.findFirst({
      where: { id: employeeId, businessId, isActive: true, isDeleted: false },
      include: {
        workingHours: true,
        timeOff: {
          where: {
            startAt: { lt: dayBounds.end },
            endAt: { gt: dayBounds.start },
          },
          select: { startAt: true, endAt: true },
        },
      },
    }),
    prisma.service.findFirst({
      where: { id: serviceId, businessId, isActive: true, isDeleted: false },
      include: { employeeServices: { select: { employeeId: true } } },
    }),
  ]);

  if (
    !employee ||
    !service ||
    !service.employeeServices.some((item) => item.employeeId === employee.id)
  ) {
    return [];
  }

  const bookings = await prisma.booking.findMany({
    where: {
      employeeId: employee.id,
      status: { in: activeBookingStatuses },
      startAt: { lt: dayBounds.end },
      endAt: { gt: dayBounds.start },
    },
    select: { startAt: true, endAt: true, status: true },
  });

  return getAvailableSlots({
    dateValue: date,
    timezone,
    workingHours: employee.workingHours,
    timeOff: employee.timeOff,
    bookings,
    durationMinutes: service.durationMinutes,
  });
}

function serializeSlots(slots) {
  return slots.map(({ startAt, endAt }) => ({
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
  }));
}

async function getAvailability(req, res) {
  try {
    const membership = await findMembership(req.userId, req.query.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    const { employeeId, serviceId, date } = req.query;
    if (
      typeof employeeId !== "string" ||
      typeof serviceId !== "string" ||
      typeof date !== "string"
    ) {
      return res.status(400).json({ message: "Choose an employee, service, and date." });
    }

    const slots = await findAvailabilitySlots({
      businessId: membership.businessId,
      timezone: membership.business.timezone,
      employeeId,
      serviceId,
      date,
    });

    return res.json({ slots: serializeSlots(slots) });
  } catch (error) {
    if (error.message === "INVALID_DATE" || error.message === "INVALID_LOCAL_TIME") {
      return res.status(400).json({ message: "Choose a valid business date." });
    }

    console.error("Load booking availability error:", error);
    return res.status(500).json({ message: "Could not load available booking times." });
  }
}

async function getPublicAvailability(req, res) {
  try {
    const { employeeId, serviceId, date } = req.query;
    if (
      typeof employeeId !== "string" ||
      typeof serviceId !== "string" ||
      typeof date !== "string"
    ) {
      return res.status(400).json({ message: "Choose an employee, service, and date." });
    }

    const business = await prisma.business.findUnique({
      where: { slug: req.params.slug },
      select: { id: true, timezone: true },
    });
    if (!business) {
      return res.status(404).json({ message: "Business page not found." });
    }

    const slots = await findAvailabilitySlots({
      businessId: business.id,
      timezone: business.timezone,
      employeeId,
      serviceId,
      date,
    });
    return res.json({ slots: serializeSlots(slots) });
  } catch (error) {
    if (error.message === "INVALID_DATE" || error.message === "INVALID_LOCAL_TIME") {
      return res.status(400).json({ message: "Choose a valid business date." });
    }

    console.error("Load public booking availability error:", error);
    return res.status(500).json({ message: "Could not load available booking times." });
  }
}

async function createEmployee(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return res.status(403).json({ message: "You cannot manage workspace settings." });
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const imageValue = req.body?.profileImageUrl;
    if (
      imageValue !== undefined &&
      imageValue !== null &&
      typeof imageValue !== "string"
    ) {
      return res.status(400).json({ message: "Choose a valid employee profile image." });
    }
    const profileImageUrl =
      typeof imageValue === "string" && imageValue
        ? imageValue
        : null;
    if (!name || name.length > 160 || description.length > 1000) {
      return res.status(400).json({ message: "Enter an employee name (up to 160 characters)." });
    }
    if (
      profileImageUrl &&
      (profileImageUrl.length > 160_000 ||
        !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(profileImageUrl))
    ) {
      return res.status(400).json({ message: "Choose a valid employee profile image under 120 KB." });
    }

    const employee = await prisma.employee.create({
      data: {
        businessId: membership.businessId,
        name,
        description: description || null,
        profileImageUrl,
      },
      include: { workingHours: true },
    });

    return res.status(201).json({ employee });
  } catch (error) {
    console.error("Create employee error:", error);
    return res.status(500).json({ message: "Could not add the employee." });
  }
}

async function updateProfile(req, res) {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim() : "";
    if (!name || name.length > 160) {
      return res.status(400).json({ message: "Enter a name up to 160 characters." });
    }

    const user = await prisma.user.update({
      where: { id: req.userId },
      data: { name },
      select: { id: true, name: true, email: true },
    });

    return res.json({ user });
  } catch (error) {
    console.error("Update profile error:", error);
    return res.status(500).json({ message: "Could not update your profile." });
  }
}

async function updateEmployee(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return res.status(403).json({ message: "You cannot manage workspace settings." });
    }

    const current = await prisma.employee.findFirst({
      where: {
        id: req.params.employeeId,
        businessId: membership.businessId,
        isDeleted: false,
      },
      select: { id: true },
    });
    if (!current) {
      return res.status(404).json({ message: "Employee not found in this workspace." });
    }

    if (typeof req.body?.isActive === "boolean") {
      await prisma.employee.update({
        where: { id: current.id },
        data: { isActive: req.body.isActive },
      });
    } else {
      const { name, description, profileImageUrl } = req.body ?? {};
      if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 160 ||
        typeof description !== "string" ||
        description.trim().length > 1000
      ) {
        return res.status(400).json({ message: "Check the employee name and description." });
      }
      if (
        profileImageUrl !== null &&
        profileImageUrl !== "" &&
        (typeof profileImageUrl !== "string" ||
          profileImageUrl.length > 160_000 ||
          !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(profileImageUrl))
      ) {
        return res.status(400).json({ message: "Choose a valid employee profile image under 120 KB." });
      }
      await prisma.employee.update({
        where: { id: current.id },
        data: {
          name: name.trim(),
          description: description.trim() || null,
          profileImageUrl: profileImageUrl || null,
        },
      });
    }

    const employee = await prisma.employee.findUnique({
      where: { id: current.id },
      include: { workingHours: true },
    });

    return res.json({ employee });
  } catch (error) {
    console.error("Update employee error:", error);
    return res.status(500).json({ message: "Could not update the employee." });
  }
}

async function deleteEmployee(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }
    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return res.status(403).json({ message: "You cannot manage workspace settings." });
    }

    const employee = await prisma.employee.findFirst({
      where: {
        id: req.params.employeeId,
        businessId: membership.businessId,
        isDeleted: false,
      },
      select: { id: true },
    });
    if (!employee) {
      return res.status(404).json({ message: "Employee not found in this workspace." });
    }

    await prisma.$transaction(async (tx) => {
      await tx.employeeService.deleteMany({ where: { employeeId: employee.id } });
      await tx.workingHours.deleteMany({ where: { employeeId: employee.id } });
      await tx.timeOff.deleteMany({ where: { employeeId: employee.id } });
      await tx.employee.update({
        where: { id: employee.id },
        data: {
          isActive: false,
          isDeleted: true,
          description: null,
          profileImageUrl: null,
        },
      });
    });

    return res.json({ message: "Employee removed." });
  } catch (error) {
    console.error("Delete employee error:", error);
    return res.status(500).json({ message: "Could not remove the employee." });
  }
}

async function saveWorkingHours(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return res.status(403).json({ message: "You cannot manage workspace settings." });
    }

    if (!Array.isArray(req.body?.intervals)) {
      return res.status(400).json({ message: "Add at least one valid working-hours interval." });
    }

    const intervals = [];
    for (const interval of req.body.intervals) {
      if (!isRecord(interval)) {
        return res.status(400).json({ message: "Add valid working-hours intervals." });
      }

      const { dayOfWeek } = interval;
      const startTime = parseTime(interval.startTime);
      const endTime = parseTime(interval.endTime);

      if (
        !Number.isInteger(dayOfWeek) ||
        dayOfWeek < 0 ||
        dayOfWeek > 6 ||
        !startTime ||
        !endTime ||
        startTime >= endTime
      ) {
        return res.status(400).json({ message: "Check each working-hours interval." });
      }

      intervals.push({ dayOfWeek, startTime, endTime });
    }

    const intervalsByDay = new Map();
    for (const interval of intervals) {
      const dayIntervals = intervalsByDay.get(interval.dayOfWeek) ?? [];
      dayIntervals.push(interval);
      intervalsByDay.set(interval.dayOfWeek, dayIntervals);
    }
    for (const dayIntervals of intervalsByDay.values()) {
      dayIntervals.sort((left, right) => left.startTime - right.startTime);
      if (
        dayIntervals.some(
          (interval, index) =>
            index > 0 && interval.startTime < dayIntervals[index - 1].endTime,
        )
      ) {
        return res.status(400).json({
          message: "Working-hour intervals on the same day cannot overlap.",
        });
      }
    }

    const employee = await prisma.employee.findFirst({
      where: {
        id: req.params.employeeId,
        businessId: membership.businessId,
        isDeleted: false,
      },
      select: { id: true },
    });

    if (!employee) {
      return res.status(404).json({ message: "Employee not found in this workspace." });
    }

    const workingHours = await prisma.$transaction(async (tx) => {
      await tx.workingHours.deleteMany({ where: { employeeId: employee.id } });

      if (intervals.length) {
        await tx.workingHours.createMany({
          data: intervals.map((interval) => ({
            ...interval,
            employeeId: employee.id,
          })),
        });
      }

      return tx.workingHours.findMany({
        where: { employeeId: employee.id },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      });
    });

    return res.json({ workingHours });
  } catch (error) {
    console.error("Save working hours error:", error);
    return res.status(500).json({ message: "Could not save working hours." });
  }
}

async function createService(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return res.status(403).json({ message: "You cannot manage workspace settings." });
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const durationMinutes = Number(req.body?.durationMinutes);
    const price = Number(req.body?.price);
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const color = req.body?.color ?? "#2663eb";
    const requestedEmployeeIds = req.body?.employeeIds;

    if (
      !Array.isArray(requestedEmployeeIds) ||
      requestedEmployeeIds.some((id) => typeof id !== "string")
    ) {
      return res.status(400).json({ message: "Select at least one active employee." });
    }

    const employeeIds = [...new Set(requestedEmployeeIds)];

    if (
      !name ||
      name.length > 160 ||
      description.length > 1000 ||
      typeof color !== "string" ||
      !allowedServiceColors.has(color) ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1 ||
      durationMinutes > 1440 ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > 99999999.99 ||
      employeeIds.length === 0 ||
      employeeIds.some((id) => typeof id !== "string")
    ) {
      return res.status(400).json({ message: "Check the service details and assigned employees." });
    }

    const employees = await prisma.employee.findMany({
      where: {
        id: { in: employeeIds },
        businessId: membership.businessId,
        isActive: true,
        isDeleted: false,
      },
      select: { id: true },
    });

    if (employees.length !== employeeIds.length) {
      return res.status(400).json({ message: "Select active employees from this workspace." });
    }

    const service = await prisma.service.create({
      data: {
        businessId: membership.businessId,
        name,
        description: description || null,
        color,
        durationMinutes,
        price,
        employeeServices: {
          create: employeeIds.map((employeeId) => ({ employeeId })),
        },
      },
      include: {
        employeeServices: {
          include: { employee: { select: { id: true, name: true, isActive: true } } },
        },
      },
    });

    return res.status(201).json({ service });
  } catch (error) {
    console.error("Create service error:", error);
    return res.status(500).json({ message: "Could not add the service." });
  }
}

async function updateService(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return res.status(403).json({ message: "You cannot manage workspace settings." });
    }

    const existing = await prisma.service.findFirst({
      where: {
        id: req.params.serviceId,
        businessId: membership.businessId,
        isDeleted: false,
      },
      select: { id: true, color: true },
    });
    if (!existing) {
      return res.status(404).json({ message: "Service not found in this workspace." });
    }

    let data;
    let employeeIdsToAssign;
    if (typeof req.body?.isActive === "boolean") {
      data = { isActive: req.body.isActive };
    } else {
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      const description =
        typeof req.body?.description === "string" ? req.body.description.trim() : "";
      const color = req.body?.color ?? existing.color;
      const employeeIds = req.body?.employeeIds;
      const durationMinutes =
        req.body?.durationMinutes === undefined
          ? undefined
          : Number(req.body.durationMinutes);
      const price =
        req.body?.price === undefined ? undefined : Number(req.body.price);
      if (
        !name ||
        name.length > 160 ||
        description.length > 1000 ||
        typeof color !== "string" ||
        !allowedServiceColors.has(color) ||
        (durationMinutes !== undefined &&
          (!Number.isInteger(durationMinutes) ||
            durationMinutes < 1 ||
            durationMinutes > 1440)) ||
        (price !== undefined &&
          (!Number.isFinite(price) || price < 0 || price > 99999999.99)) ||
        (employeeIds !== undefined &&
          (!Array.isArray(employeeIds) ||
            employeeIds.length === 0 ||
            employeeIds.some((id) => typeof id !== "string")))
      ) {
        return res.status(400).json({ message: "Check the service name and description." });
      }
      data = { name, description: description || null, color };
      if (durationMinutes !== undefined) data.durationMinutes = durationMinutes;
      if (price !== undefined) data.price = price;
      if (employeeIds !== undefined) {
        employeeIdsToAssign = [...new Set(employeeIds)];
        const employees = await prisma.employee.findMany({
          where: {
            id: { in: employeeIdsToAssign },
            businessId: membership.businessId,
            isActive: true,
            isDeleted: false,
          },
          select: { id: true },
        });
        if (employees.length !== employeeIdsToAssign.length) {
          return res.status(400).json({
            message: "Select active employees from this workspace.",
          });
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.service.update({
        where: { id: existing.id },
        data,
      });
      if (employeeIdsToAssign) {
        await tx.employeeService.deleteMany({
          where: { serviceId: existing.id },
        });
        await tx.employeeService.createMany({
          data: employeeIdsToAssign.map((employeeId) => ({
            serviceId: existing.id,
            employeeId,
          })),
        });
      }
    });

    const updatedService = await prisma.service.findUnique({
      where: { id: existing.id },
      include: {
        employeeServices: {
          include: { employee: { select: { id: true, name: true, isActive: true } } },
        },
      },
    });

    return res.json({ service: updatedService });
  } catch (error) {
    console.error("Update service error:", error);
    return res.status(500).json({ message: "Could not update the service." });
  }
}

async function deleteService(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }
    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return res.status(403).json({ message: "You cannot manage workspace settings." });
    }

    const service = await prisma.service.findFirst({
      where: {
        id: req.params.serviceId,
        businessId: membership.businessId,
        isDeleted: false,
      },
      select: { id: true },
    });
    if (!service) {
      return res.status(404).json({ message: "Service not found in this workspace." });
    }

    await prisma.$transaction(async (tx) => {
      await tx.employeeService.deleteMany({ where: { serviceId: service.id } });
      await tx.service.update({
        where: { id: service.id },
        data: { isActive: false, isDeleted: true },
      });
    });

    return res.json({ message: "Service removed." });
  } catch (error) {
    console.error("Delete service error:", error);
    return res.status(500).json({ message: "Could not remove the service." });
  }
}

async function createBookingForBusiness(req, res, business, { isPublic = false } = {}) {
  try {
    const customerName =
      typeof req.body?.customerName === "string" ? req.body.customerName.trim() : "";
    const customerEmail =
      typeof req.body?.customerEmail === "string"
        ? req.body.customerEmail.trim().toLowerCase()
        : "";
    const customerPhone =
      typeof req.body?.customerPhone === "string" ? req.body.customerPhone.trim() : "";
    const startAt = parseDate(req.body?.startAt);
    const { employeeId, serviceId } = req.body || {};
    const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail);

    if (
      !customerName ||
      customerName.length > 160 ||
      !emailIsValid ||
      customerEmail.length > 320 ||
      customerPhone.length > 40 ||
      !startAt ||
      typeof employeeId !== "string" ||
      typeof serviceId !== "string"
    ) {
      return res.status(400).json({ message: "Check the customer and booking details." });
    }

    const [employee, service] = await Promise.all([
      prisma.employee.findFirst({
        where: {
          id: employeeId,
          businessId: business.id,
          isActive: true,
          isDeleted: false,
        },
        include: { workingHours: true },
      }),
      prisma.service.findFirst({
        where: {
          id: serviceId,
          businessId: business.id,
          isActive: true,
          isDeleted: false,
        },
        include: {
          employeeServices: { select: { employeeId: true } },
        },
      }),
    ]);

    if (!employee) {
      return res.status(400).json({ message: "Employee is not active in this business." });
    }

    if (!service) {
      return res.status(400).json({ message: "Service is not active in this business." });
    }

    if (!service.employeeServices.some((item) => item.employeeId === employee.id)) {
      return res.status(400).json({ message: "Assign this service to the selected employee first." });
    }

    const dateValue = getLocalDateValue(startAt, business.timezone);
    const dayBounds = getBusinessDayBounds(
      dateValue,
      business.timezone,
    );
    const [timeOff, bookings] = await Promise.all([
      prisma.timeOff.findMany({
        where: {
          employeeId: employee.id,
          startAt: { lt: dayBounds.end },
          endAt: { gt: dayBounds.start },
        },
        select: { startAt: true, endAt: true },
      }),
      prisma.booking.findMany({
        where: {
          employeeId: employee.id,
          status: { in: activeBookingStatuses },
          startAt: { lt: dayBounds.end },
          endAt: { gt: dayBounds.start },
        },
        select: { startAt: true, endAt: true, status: true },
      }),
    ]);
    const availableSlots = getAvailableSlots({
      dateValue,
      timezone: business.timezone,
      workingHours: employee.workingHours,
      timeOff,
      bookings,
      durationMinutes: service.durationMinutes,
    });
    const selectedSlot = availableSlots.find(
      (slot) => slot.startAt.getTime() === startAt.getTime(),
    );

    if (!selectedSlot) {
      return res.status(409).json({
        message: "This time is no longer available. Choose another slot.",
      });
    }
    const endAt = selectedSlot.endAt;

    const booking = await prisma.$transaction(async (tx) => {
      const customerKey = {
        businessId_email: { businessId: business.id, email: customerEmail },
      };
      const newCustomer = {
        businessId: business.id,
        name: customerName,
        email: customerEmail,
        phone: customerPhone || null,
      };
      const customerSelect = { id: true };
      let customer;
      if (isPublic) {
        // The unique key lets concurrent guest bookings reuse the same customer.
        await tx.customer.createMany({ data: newCustomer, skipDuplicates: true });
        customer = await tx.customer.findUniqueOrThrow({
          where: customerKey,
          select: customerSelect,
        });
      } else {
        customer = await tx.customer.upsert({
          where: customerKey,
          create: newCustomer,
          update: {
            name: customerName,
            ...(customerPhone ? { phone: customerPhone } : {}),
          },
          select: customerSelect,
        });
      }

      const bookingSelection = isPublic
        ? {
            select: {
              serviceName: true,
              startAt: true,
              employee: { select: { name: true } },
            },
          }
        : {
            include: {
              customer: { select: { id: true, name: true, email: true, phone: true } },
              employee: { select: { id: true, name: true } },
            },
          };

      return tx.booking.create({
        data: {
          businessId: business.id,
          customerId: customer.id,
          employeeId: employee.id,
          serviceId: service.id,
          startAt,
          endAt,
          status: "CONFIRMED",
          serviceName: service.name,
          durationMinutes: service.durationMinutes,
          price: service.price,
        },
        ...bookingSelection,
      });
    });

    return res.status(201).json({ booking });
  } catch (error) {
    if (isBookingOverlap(error)) {
      return res.status(409).json({ message: bookingOverlapMessage });
    }

    console.error("Create booking error:", error);
    return res.status(500).json({ message: "Could not create the booking." });
  }
}

async function createBooking(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    return createBookingForBusiness(req, res, membership.business);
  } catch (error) {
    console.error("Create dashboard booking error:", error);
    return res.status(500).json({ message: "Could not create the booking." });
  }
}

async function createPublicBooking(req, res) {
  try {
    const business = await prisma.business.findUnique({
      where: { slug: req.params.slug },
      select: { id: true, timezone: true },
    });
    if (!business) {
      return res.status(404).json({ message: "Business page not found." });
    }

    return createBookingForBusiness(req, res, business, { isPublic: true });
  } catch (error) {
    console.error("Create public booking error:", error);
    return res.status(500).json({ message: "Could not create the booking." });
  }
}

async function updatePublicPage(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }
    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return res.status(403).json({ message: "Only an owner or administrator can edit this page." });
    }

    const {
      description,
      address,
      contactPhone,
      contactEmail,
      logoImageUrl,
      coverImageUrl,
      galleryImageUrls,
      primaryColor,
      accentColor,
      heroWelcome,
      heroTitle,
    } = req.body || {};
    const optionalText = (value, maxLength) => {
      if (typeof value !== "string" || value.trim().length > maxLength) return null;
      return value.trim() || null;
    };
    const optionalImageUrl = (value) => {
      if (typeof value !== "string" || !value.trim()) return null;
      if (value.trim().length > 2048) return false;
      try {
        const url = new URL(value.trim());
        return url.protocol === "https:" ? url.toString() : false;
      } catch {
        return false;
      }
    };
    const normalizedEmail =
      typeof contactEmail === "string" ? contactEmail.trim().toLowerCase() : "";
    const normalizedGallery = Array.isArray(galleryImageUrls)
      ? galleryImageUrls.map((url) => optionalImageUrl(url))
      : null;

    if (
      typeof description !== "string" ||
      description.trim().length > 1000 ||
      typeof heroWelcome !== "string" ||
      heroWelcome.trim().length > 100 ||
      typeof heroTitle !== "string" ||
      heroTitle.trim().length > 180 ||
      typeof address !== "string" ||
      address.trim().length > 255 ||
      typeof contactPhone !== "string" ||
      contactPhone.trim().length > 40 ||
      typeof contactEmail !== "string" ||
      normalizedEmail.length > 320 ||
      (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) ||
      typeof primaryColor !== "string" ||
      !/^#[0-9a-f]{6}$/i.test(primaryColor) ||
      typeof accentColor !== "string" ||
      !/^#[0-9a-f]{6}$/i.test(accentColor) ||
      (logoImageUrl !== "" && !optionalImageUrl(logoImageUrl)) ||
      (coverImageUrl !== "" && !optionalImageUrl(coverImageUrl)) ||
      !normalizedGallery ||
      normalizedGallery.length > 6 ||
      normalizedGallery.some((url) => !url)
    ) {
      return res.status(400).json({ message: "Check the public page settings and image URLs." });
    }

    const business = await prisma.business.update({
      where: { id: membership.businessId },
      data: {
        description: optionalText(description, 1000),
        heroWelcome: optionalText(heroWelcome, 100),
        heroTitle: optionalText(heroTitle, 180),
        address: optionalText(address, 255),
        contactPhone: optionalText(contactPhone, 40),
        contactEmail: normalizedEmail || null,
        logoImageUrl: optionalImageUrl(logoImageUrl),
        coverImageUrl: optionalImageUrl(coverImageUrl),
        galleryImageUrls: normalizedGallery,
        primaryColor,
        accentColor,
      },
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

    return res.json({ business });
  } catch (error) {
    console.error("Update public page settings error:", error);
    return res.status(500).json({ message: "Could not save the public page settings." });
  }
}

async function updateBooking(req, res) {
  try {
    const membership = await findMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    const status = req.body?.status;
    if (typeof status !== "string" || !allowedBookingStatuses.has(status)) {
      return res.status(400).json({ message: "Choose a valid booking status." });
    }

    const result = await prisma.booking.updateMany({
      where: {
        id: req.params.bookingId,
        businessId: membership.businessId,
      },
      data: {
        status,
        cancelledAt: status === "CANCELLED" ? new Date() : null,
      },
    });

    if (result.count === 0) {
      return res.status(404).json({ message: "Booking not found in this workspace." });
    }

    const booking = await prisma.booking.findUnique({
      where: { id: req.params.bookingId },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        employee: { select: { id: true, name: true } },
      },
    });

    return res.json({ booking });
  } catch (error) {
    if (isBookingOverlap(error)) {
      return res.status(409).json({ message: bookingOverlapMessage });
    }

    console.error("Update booking error:", error);
    return res.status(500).json({ message: "Could not update the booking." });
  }
}

module.exports = {
  createBooking,
  createPublicBooking,
  createEmployee,
  createService,
  deleteEmployee,
  deleteService,
  getAvailability,
  getPublicAvailability,
  getWorkspace,
  saveWorkingHours,
  updatePublicPage,
  updateBooking,
  updateEmployee,
  updateProfile,
  updateService,
};
