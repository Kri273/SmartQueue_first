const prisma = require("../utils/prisma");
const { parseDate } = require("../utils/dateTime");
const {
  activeBookingStatuses,
  getAvailableSlots,
  getBusinessDayBounds,
  getLocalDateValue,
} = require("../utils/availability");

const allowedStatuses = new Set([...activeBookingStatuses, "CANCELLED", "COMPLETED", "NO_SHOW"]);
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

async function getSlots({ employee, service, date, timezone, dayBounds }) {
  const overlap = {
    employeeId: employee.id,
    startAt: { lt: dayBounds.end },
    endAt: { gt: dayBounds.start },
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

  return getAvailableSlots({
    dateValue: date,
    timezone,
    workingHours: employee.workingHours,
    timeOff,
    bookings,
    durationMinutes: service.durationMinutes,
  });
}

async function listAvailability(business, { employeeId, serviceId, date }) {
  let dayBounds;
  try {
    dayBounds = getBusinessDayBounds(date, business.timezone);
  } catch (error) {
    if (error.message === "INVALID_DATE" || error.message === "INVALID_LOCAL_TIME") {
      throw new BookingError(400, "Choose a valid business date.");
    }
    throw error;
  }

  const [employee, service] = await findBookingResources(business.id, employeeId, serviceId);
  if (!employee || !service || !isAssigned(employee, service)) return [];

  return getSlots({ employee, service, date, timezone: business.timezone, dayBounds });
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
  const { employeeId, serviceId } = input ?? {};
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
    throw new BookingError(400, "Check the customer and booking details.");
  }

  const [employee, service] = await findBookingResources(business.id, employeeId, serviceId);
  if (!employee) {
    throw new BookingError(400, "Employee is not active in this business.");
  }
  if (!service) {
    throw new BookingError(400, "Service is not active in this business.");
  }
  if (!isAssigned(employee, service)) {
    throw new BookingError(400, "Assign this service to the selected employee first.");
  }

  const timezone = business.timezone;
  const date = getLocalDateValue(startAt, timezone);
  const dayBounds = getBusinessDayBounds(date, timezone);
  const slots = await getSlots({ employee, service, date, timezone, dayBounds });
  const selectedSlot = slots.find((slot) => slot.startAt.getTime() === startAt.getTime());
  if (!selectedSlot) {
    throw new BookingError(409, "This time is no longer available. Choose another slot.");
  }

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
    const selectCustomerId = { id: true };
    let customer;
    if (isPublic) {
      // The unique key lets concurrent guest bookings reuse the same customer.
      await tx.customer.createMany({ data: newCustomer, skipDuplicates: true });
      customer = await tx.customer.findUniqueOrThrow({ where, select: selectCustomerId });
    } else {
      customer = await tx.customer.upsert({
        where,
        create: newCustomer,
        update: {
          name: customerName,
          ...(customerPhone ? { phone: customerPhone } : {}),
        },
        select: selectCustomerId,
      });
    }

    return tx.booking.create({
      data: {
        businessId: business.id,
        customerId: customer.id,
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

module.exports = { BookingError, createBooking, listAvailability, updateBookingStatus };
