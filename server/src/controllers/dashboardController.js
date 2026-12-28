const prisma = require("../utils/prisma");
const { BookingAssignmentMode } = require("@prisma/client");
const { parseDate } = require("../utils/dateTime");
const { isUuid } = require("../utils/identifiers");
const { findWorkspaceMembership, canManageWorkspace } = require("../services/workspaceAccess");
const { activeBookingStatuses } = require("../utils/availability");

const notificationBookingDetails = {
  customer: { select: { id: true, name: true, email: true, phone: true } },
  employee: { select: { id: true, name: true } },
};

const workspaceBookingDetails = {
  ...notificationBookingDetails,
  service: { select: { color: true } },
};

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

const allowedBookingAssignmentModes = new Set(Object.values(BookingAssignmentMode));

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseTime(value) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    return null;
  }

  const [hours, minutes] = value.split(":").map(Number);
  return new Date(Date.UTC(1970, 0, 1, hours, minutes));
}

async function getWorkspace(req, res) {
  try {
    const membership = await findWorkspaceMembership(req.userId, req.query.businessId);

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

    const hasTodayRange = req.query.todayFrom !== undefined || req.query.todayTo !== undefined;
    const todayFrom = parseDate(req.query.todayFrom);
    const todayTo = parseDate(req.query.todayTo);
    if (
      hasTodayRange &&
      (!todayFrom || !todayTo || todayFrom >= todayTo ||
        todayTo.getTime() - todayFrom.getTime() > 48 * 60 * 60 * 1000)
    ) {
      return res.status(400).json({
        message: "Choose a valid date range for today's bookings.",
      });
    }

    const now = new Date();
    const [
      employees,
      services,
      bookings,
      todaysBookings,
      recentBookings,
      upcomingBookings,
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
        include: workspaceBookingDetails,
        orderBy: { startAt: "asc" },
      }),
      hasTodayRange
        ? prisma.booking.findMany({
            where: {
              businessId: membership.businessId,
              startAt: { gte: todayFrom, lt: todayTo },
              status: { not: "CANCELLED" },
            },
            include: workspaceBookingDetails,
            orderBy: { startAt: "asc" },
          })
        : [],
      prisma.booking.findMany({
        where: {
          businessId: membership.businessId,
          createdAt: { gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
        },
        include: notificationBookingDetails,
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.booking.findMany({
        where: {
          businessId: membership.businessId,
          startAt: { gte: now },
          status: { in: activeBookingStatuses },
        },
        include: notificationBookingDetails,
        orderBy: [{ startAt: "asc" }, { id: "asc" }],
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
      todaysBookings,
      recentBookings,
      upcomingBookings,
    });
  } catch (error) {
    console.error("Load dashboard error:", error);
    return res.status(500).json({ message: "Could not load the workspace." });
  }
}

async function createEmployee(req, res) {
  try {
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!canManageWorkspace(membership.role)) {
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
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!canManageWorkspace(membership.role)) {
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
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }
    if (!canManageWorkspace(membership.role)) {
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
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!canManageWorkspace(membership.role)) {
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
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!canManageWorkspace(membership.role)) {
      return res.status(403).json({ message: "You cannot manage workspace settings." });
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const durationMinutes = Number(req.body?.durationMinutes);
    const price = Number(req.body?.price);
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const color = req.body?.color ?? "#2663eb";

    const { bookingAssignmentMode = BookingAssignmentMode.BOTH } = req.body ?? {};

    if (!allowedBookingAssignmentModes.has(bookingAssignmentMode)) {
      return res.status(400).json({ message: "Choose a valid specialist assignment mode." });
    }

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
      employeeIds.some((id) => !isUuid(id))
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
        bookingAssignmentMode,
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
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }

    if (!canManageWorkspace(membership.role)) {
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

      const bookingAssignmentMode = req.body?.bookingAssignmentMode;

      if (
        bookingAssignmentMode !== undefined &&
        !allowedBookingAssignmentModes.has(bookingAssignmentMode)
      ) {
        return res.status(400).json({ message: "Choose a valid specialist assignment mode." });
      }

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
            employeeIds.some((id) => !isUuid(id))))
      ) {
        return res.status(400).json({ message: "Check the service name and description." });
      }
      data = { name, description: description || null, color };
      if (bookingAssignmentMode !== undefined) {
        data.bookingAssignmentMode = bookingAssignmentMode;
      }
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
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }
    if (!canManageWorkspace(membership.role)) {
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

async function updatePublicPage(req, res) {
  try {
    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }
    if (!canManageWorkspace(membership.role)) {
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

async function updateBusiness(req, res) {
  try {
    const { businessId, name } = req.body ?? {};

    if (!businessId) {
      return res.status(400).json({ message: "Choose a workspace." });
    }

    const membership = await findWorkspaceMembership(req.userId, req.body?.businessId);
    if (!membership) {
      return res.status(404).json({ message: "Workspace not found for this account." });
    }
    if (!canManageWorkspace(membership.role)) {
      return res.status(403).json({ message: "Only an owner or administrator can edit this page." });
    }

    
    const trimmedName = typeof name === "string" ? name.trim() : "";

    if ( !trimmedName || trimmedName.length > 160 ) {
      return res.status(400).json({ message: "Enter a business name between 1 and 160 characters.", })
    }

    const business = await prisma.business.update({
      where: { id: membership.businessId },
      data: { name: trimmedName },
      
      select: {
        name: true,
      },
    });

    return res.json({ business });

  } catch (error) {
  console.error("Name change error:", error);
  return res.status(500).json({ message: "Could not save the new name." });
  }
}


module.exports = {
  createEmployee,
  createService,
  deleteEmployee,
  deleteService,
  getWorkspace,
  saveWorkingHours,
  updatePublicPage,
  updateBusiness,
  updateEmployee,
  updateProfile,
  updateService,
};
