const activeBookingStatuses = ["PENDING", "CONFIRMED"];

function parseDateParts(dateValue) {
  if (typeof dateValue !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return null;
  }

  const [year, month, day] = dateValue.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day, date };
}

function getLocalDateTime(dateValue, timeValue, timezone) {
  const parsedDate = parseDateParts(dateValue);
  if (!parsedDate || !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeValue)) {
    throw new Error("INVALID_LOCAL_TIME");
  }

  const [hour, minute] = timeValue.split(":").map(Number);
  const desired = Date.UTC(
    parsedDate.year,
    parsedDate.month - 1,
    parsedDate.day,
    hour,
    minute,
  );
  let timestamp = desired;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(timestamp));
    const values = Object.fromEntries(
      parts.map(({ type, value }) => [type, value]),
    );
    const represented = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
    );
    const adjustment = desired - represented;
    timestamp += adjustment;
    if (adjustment === 0) break;
  }

  const result = new Date(timestamp);
  const actual = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(result);
  const values = Object.fromEntries(
    actual.map(({ type, value }) => [type, value]),
  );

  if (
    Number(values.year) !== parsedDate.year ||
    Number(values.month) !== parsedDate.month ||
    Number(values.day) !== parsedDate.day ||
    Number(values.hour) !== hour ||
    Number(values.minute) !== minute
  ) {
    throw new Error("INVALID_LOCAL_TIME");
  }

  return result;
}

function getBusinessDayBounds(dateValue, timezone) {
  const parsedDate = parseDateParts(dateValue);
  if (!parsedDate) throw new Error("INVALID_DATE");

  const nextDate = new Date(parsedDate.date.getTime() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return {
    start: getLocalDateTime(dateValue, "00:00", timezone),
    end: getLocalDateTime(nextDate, "00:00", timezone),
  };
}

function getLocalDateValue(date, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function getTimeMinutes(value) {
  const time = new Date(value);
  return time.getUTCHours() * 60 + time.getUTCMinutes();
}

function formatTimeMinutes(value) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(
    value % 60,
  ).padStart(2, "0")}`;
}

function overlaps(startAt, endAt, interval) {
  return startAt < new Date(interval.endAt) && endAt > new Date(interval.startAt);
}

function getAvailableSlots({
  dateValue,
  timezone,
  workingHours,
  timeOff = [],
  bookings = [],
  durationMinutes,
  now = new Date(),
  slotIntervalMinutes = 15,
  stopAtFirst = false,
}) {
  const parsedDate = parseDateParts(dateValue);
  if (!parsedDate || !Number.isInteger(durationMinutes) || durationMinutes < 1) {
    return [];
  }

  const dayOfWeek = parsedDate.date.getUTCDay();
  const busyIntervals = [
    ...timeOff,
    ...bookings.filter((booking) => activeBookingStatuses.includes(booking.status)),
  ];
  const slots = [];

  for (const interval of workingHours) {
    if (interval.dayOfWeek !== dayOfWeek) continue;

    const startMinutes = getTimeMinutes(interval.startTime);
    const endMinutes = getTimeMinutes(interval.endTime);
    const firstCandidate =
      Math.ceil(startMinutes / slotIntervalMinutes) * slotIntervalMinutes;

    for (
      let candidate = firstCandidate;
      candidate + durationMinutes <= endMinutes;
      candidate += slotIntervalMinutes
    ) {
      let startAt;
      try {
        startAt = getLocalDateTime(
          dateValue,
          formatTimeMinutes(candidate),
          timezone,
        );
      } catch (error) {
        if (error.message === "INVALID_LOCAL_TIME") continue;
        throw error;
      }

      const endAt = new Date(startAt.getTime() + durationMinutes * 60_000);
      if (
        startAt <= now ||
        busyIntervals.some((busy) => overlaps(startAt, endAt, busy))
      ) {
        continue;
      }

      slots.push({ startAt, endAt });
      if (stopAtFirst) return slots;
    }
  }

  return slots.sort((left, right) => left.startAt - right.startAt);
}

module.exports = {
  activeBookingStatuses,
  getAvailableSlots,
  getBusinessDayBounds,
  getLocalDateTime,
  getLocalDateValue,
};
