const { BookingAssignmentMode } = require("@prisma/client");
const prisma = require("../utils/prisma");
const { parseDate } = require("../utils/dateTime");
const { isUuid } = require("../utils/identifiers");
const {
  activeBookingStatuses,
  getAvailableSlots,
  getBusinessDayBounds,
  getLocalDateValue,
} = require("../utils/availability");

const allowedStatuses = new Set([...activeBookingStatuses, "CANCELLED", "COMPLETED", "NO_SHOW"]);
const nextAvailableDateSearchDays = 60;
const dashboardDetails = {
  customer: { select: { id: true, name: true, email: true, phone: true } },
  employee: { select: { id: true, name: true } },
};
const guestConfirmation = {
  serviceName: true,
  startAt: true,
  employee: { select: { name: true } },
};

class BookingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function findBookingResources(businessId, employeeId, serviceId) {
  const active = { businessId, isActive: true, isDeleted: false };
  return Promise.all([
    prisma.employee.findFirst({
      where: { ...active, id: employeeId },
      include: { workingHours: true },
    }),
    prisma.service.findFirst({
      where: { ...active, id: serviceId },
      include: { employeeServices: { select: { employeeId: true } } },
    }),
  ]);
}

function isAssigned(employee, service) {
  return service.employeeServices.some(({ employeeId }) => employeeId === employee.id);
}

function findActiveService(businessId, serviceId) {
  return prisma.service.findFirst({
    where: { id: serviceId, businessId, isActive: true, isDeleted: false },
  });
}

function checkPublicAssignmentMode(service, automatic) {
  if (automatic && service.bookingAssignmentMode === BookingAssignmentMode.NAMED_ONLY) {
    throw new BookingError(400, "Choose a specialist for this service.");
  }
  if (!automatic && service.bookingAssignmentMode === BookingAssignmentMode.AUTO_ONLY) {
    throw new BookingError(400, "This service uses automatic specialist assignment.");
  }
}

async function findBusyIntervals(employeeId, bounds) {
  const overlap = {
    employeeId,
    startAt: { lt: bounds.end },
    endAt: { gt: bounds.start },
  };
  const [timeOff, bookings] = await Promise.all([
    prisma.timeOff.findMany({
      where: overlap,
      select: { startAt: true, endAt: true },
    }),
    prisma.booking.findMany({
      where: { ...overlap, status: { in: activeBookingStatuses } },
      select: { startAt: true, endAt: true, status: true },
    }),
  ]);

  return { timeOff, bookings };
}

async function getSlots({ employee, service, date, timezone, dayBounds }) {
  const busyIntervals = await findBusyIntervals(employee.id, dayBounds);
  return getAvailableSlots({
    dateValue: date,
    timezone,
    workingHours: employee.workingHours,
    ...busyIntervals,
    durationMinutes: service.durationMinutes,
  });
}

function readDayBounds(date, timezone) {
  try {
    return getBusinessDayBounds(date, timezone);
  } catch (error) {
    if (error.message === "INVALID_DATE" || error.message === "INVALID_LOCAL_TIME") {
      throw new BookingError(400, "Choose a valid business date.");
    }
    throw error;
  }
}

async function listAvailability(business, { employeeId, serviceId, assignment, date }, { isPublic = false } = {}) {
  const dayBounds = readDayBounds(date, business.timezone);

  if (assignment === "auto") {
    const service = await findActiveService(business.id, serviceId);
    if (!service) return [];
    if (isPublic) checkPublicAssignmentMode(service, true);

    const employees = await prisma.employee.findMany({
      where: {
        businessId: business.id,
        isActive: true,
        isDeleted: false,
        employeeServices: {
          some: { serviceId: service.id },
        },
      },
      include: { workingHours: true },
    });
    const slotsByEmployee = await Promise.all(
      employees.map((employee) =>
        getSlots({ employee, service, date, timezone: business.timezone, dayBounds }),
      ),
    );

    const slotsByStart = new Map();

    for (const slot of slotsByEmployee.flat()) {
      slotsByStart.set(slot.startAt.getTime(), slot);
    }

    return [...slotsByStart.values()].sort(
      (first, second) => first.startAt.getTime() - second.startAt.getTime(),
    );

  }

  const [employee, service] = await findBookingResources(business.id, employeeId, serviceId);
  if (isPublic && service) checkPublicAssignmentMode(service, false);
  if (!employee || !service || !isAssigned(employee, service)) return [];

  return getSlots({ employee, service, date, timezone: business.timezone, dayBounds });
}

async function findAvailableDates(business, { employeeId, serviceId, startDate, endDate, now, firstOnly = false }) {
  const { timezone } = business;
  const firstDay = readDayBounds(startDate, timezone);
  const lastDay = readDayBounds(endDate, timezone);
  const [employee, service] = await findBookingResources(business.id, employeeId, serviceId);
  if (!employee || !service || !isAssigned(employee, service)) return [];

  const busyIntervals = await findBusyIntervals(employee.id, {
    start: firstDay.start,
    end: lastDay.end,
  });
  const dates = [];
  const end = new Date(`${endDate}T00:00:00Z`);
  for (
    const day = new Date(`${startDate}T00:00:00Z`);
    day <= end;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    const dateValue = day.toISOString().slice(0, 10);
    const slots = getAvailableSlots({
      dateValue,
      timezone,
      workingHours: employee.workingHours,
      ...busyIntervals,
      durationMinutes: service.durationMinutes,
      now,
      stopAtFirst: true,
    });
    if (slots.length) {
      dates.push(dateValue);
      if (firstOnly) break;
    }
  }
  return dates;
}

async function listAvailableDates(business, { employeeId, serviceId, month }) {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new BookingError(400, "Choose a valid business month.");
  }

  const now = new Date();
  const today = getLocalDateValue(now, business.timezone);
  const firstDate = `${month}-01`;
  readDayBounds(firstDate, business.timezone);
  if (month < today.slice(0, 7)) return [];

  const lastDay = new Date(`${firstDate}T00:00:00Z`);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  return findAvailableDates(business, {
    employeeId,
    serviceId,
    startDate: today > firstDate ? today : firstDate,
    endDate: lastDay.toISOString().slice(0, 10),
    now,
  });
}

function addCalendarDays(date, days) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

async function findNextAvailableDate(business, { employeeId, serviceId, assignment, date }) {
  readDayBounds(date, business.timezone);
  const service = await findActiveService(business.id, serviceId);
  if (!service) return null;
  checkPublicAssignmentMode(service, assignment === "auto");

  const now = new Date();
  const today = getLocalDateValue(now, business.timezone);
  const startDate = date < today ? today : addCalendarDays(date, 1);

  const search = {
    serviceId,
    startDate,
    endDate: addCalendarDays(startDate, nextAvailableDateSearchDays - 1),
    now,
    firstOnly: true,
  };

  if (assignment === "auto") {
    const employees = await prisma.employee.findMany({
      where: {
        businessId: business.id,
        isActive: true,
        isDeleted: false,
        employeeServices: { some: { serviceId } },
      },
      select: { id: true },
    });

    let earliestDate = null;

    for (const employee of employees) {
      const [candidateDate] = await findAvailableDates(business, {
        ...search,
        employeeId: employee.id,
      });

      if (candidateDate && (earliestDate === null || candidateDate < earliestDate)) {
        earliestDate = candidateDate;
      }
    }

    return earliestDate;
  }

  const [nextDate] = await findAvailableDates(business, {
    ...search,
    employeeId,
  });

  return nextDate ?? null;
}

function trimText(value) {
  return typeof value === "string" ? value.trim() : "";
}

async function withBookingConflict(operation) {
  try {
    return await operation();
  } catch (error) {
    if (
      error.code === "23P01" ||
      error.meta?.code === "23P01" ||
      error.meta?.driverAdapterError?.cause?.originalCode === "23P01"
    ) {
      throw new BookingError(409, "This employee already has a booking at that time.");
    }
    throw error;
  }
}

async function createBooking(business, input, { isPublic = false } = {}) {
  const customerName = trimText(input?.customerName);
  const customerEmail = trimText(input?.customerEmail).toLowerCase();
  const customerPhone = trimText(input?.customerPhone);
  const startAt = parseDate(input?.startAt);
  const { employeeId, serviceId, assignment } = input ?? {};
  const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail);

  const automaticBooking = isPublic && assignment === "auto" && employeeId === undefined;
  const namedBooking = assignment === undefined && isUuid(employeeId);

  if (
    !customerName ||
    customerName.length > 160 ||
    !emailIsValid ||
    customerEmail.length > 320 ||
    customerPhone.length > 40 ||
    !startAt ||
    (!automaticBooking && !namedBooking) ||
    !isUuid(serviceId)
  ) {
    throw new BookingError(400, "Check the customer and booking details.");
  }

  const timezone = business.timezone;
  const date = getLocalDateValue(startAt, timezone);
  const dayBounds = getBusinessDayBounds(date, timezone);

  if (automaticBooking) {
    const service = await findActiveService(business.id, serviceId);

    if (!service) {
      throw new BookingError(400, "Service is not active in this business.");
    }
    checkPublicAssignmentMode(service, true);

    const employees = await prisma.employee.findMany({
      where: {
        businessId: business.id,
        isActive: true,
        isDeleted: false,
        employeeServices: {
          some: { serviceId: service.id },
        },
      },
      include: { workingHours: true },
    });

    const candidates = [];

    for (const employee of employees) {
      const slots = await getSlots({ employee, service, date, timezone, dayBounds });
      const selectedSlot = slots.find(
        (slot) => slot.startAt.getTime() === startAt.getTime(),
      );

      if (selectedSlot) {
        candidates.push({ employee, selectedSlot });
      }
    }

    while (candidates.length > 0) {
      const index = Math.floor(Math.random() * candidates.length);
      const [{ employee, selectedSlot }] = candidates.splice(index, 1);
      try {
        return await saveBooking(employee, service, selectedSlot);
      } catch (error) {
        if (!(error instanceof BookingError) || error.status !== 409) {
          throw error;
        }
      }
    }
    throw new BookingError(409, "This time is no longer available. Choose another slot.");

  }

  const [employee, service] = await findBookingResources(business.id, employeeId, serviceId);
  if (!employee) {
    throw new BookingError(400, "Employee is not active in this business.");
  }
  if (!service) {
    throw new BookingError(400, "Service is not active in this business.");
  }
  if (isPublic) checkPublicAssignmentMode(service, false);
  if (!isAssigned(employee, service)) {
    throw new BookingError(400, "Assign this service to the selected employee first.");
  }

  
  const slots = await getSlots({ employee, service, date, timezone, dayBounds });
  const selectedSlot = slots.find((slot) => slot.startAt.getTime() === startAt.getTime());
  if (!selectedSlot) {
    throw new BookingError(409, "This time is no longer available. Choose another slot.");
  }

  async function saveBooking(employee, service, selectedSlot) {

    return withBookingConflict(() => prisma.$transaction(async (tx) => {
    const where = {
      businessId_email: { businessId: business.id, email: customerEmail },
    };
    const newCustomer = {
      businessId: business.id,
      name: customerName,
      email: customerEmail,
      phone: customerPhone || null,
    };
    await tx.customer.createMany({ data: newCustomer, skipDuplicates: true });
    // Keep an existing profile available until the booking is linked to it.
    let [customer] = await tx.$queryRaw`
      SELECT id FROM customers
      WHERE business_id = ${business.id}::uuid AND email = ${customerEmail}
      FOR KEY SHARE
    `;
    if (!customer) {
      // Cleanup removed the previous profile before the lock was acquired.
      await tx.customer.createMany({ data: newCustomer, skipDuplicates: true });
      customer = await tx.customer.findUniqueOrThrow({ where, select: { id: true } });
    }
    if (!isPublic) {
      await tx.customer.update({
        where: { id: customer.id },
        data: {
          name: customerName,
          ...(customerPhone ? { phone: customerPhone } : {}),
        },
        select: { id: true },
      });
    }

    return tx.booking.create({
      data: {
        businessId: business.id,
        customerId: customer.id,
        customerName,
        employeeId: employee.id,
        serviceId: service.id,
        startAt,
        endAt: selectedSlot.endAt,
        status: "CONFIRMED",
        serviceName: service.name,
        durationMinutes: service.durationMinutes,
        price: service.price,
      },
      ...(isPublic ? { select: guestConfirmation } : { include: dashboardDetails }),
    });
  }));
  }
  return saveBooking(employee, service, selectedSlot);

  
}

async function updateBookingStatus(businessId, bookingId, status) {
  if (!allowedStatuses.has(status)) {
    throw new BookingError(400, "Choose a valid booking status.");
  }

  try {
    return await withBookingConflict(() => prisma.booking.update({
      where: { id: bookingId, businessId },
      data: {
        status,
        cancelledAt: status === "CANCELLED" ? new Date() : null,
      },
      include: dashboardDetails,
    }));
  } catch (error) {
    if (error.code === "P2025") {
      throw new BookingError(404, "Booking not found in this workspace.");
    }
    throw error;
  }
}

module.exports = { BookingError, createBooking, findNextAvailableDate, listAvailability, listAvailableDates, updateBookingStatus };
