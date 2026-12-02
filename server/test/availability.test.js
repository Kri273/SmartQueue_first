const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getAvailableSlots,
  getBusinessDayBounds,
  getLocalDateTime,
  getLocalDateValue,
} = require("../src/utils/availability");

const dateValue = "2030-06-03";
const timezone = "Europe/Tallinn";
const workingHours = [
  {
    dayOfWeek: 1,
    startTime: new Date("1970-01-01T09:00:00.000Z"),
    endTime: new Date("1970-01-01T13:00:00.000Z"),
  },
  {
    dayOfWeek: 1,
    startTime: new Date("1970-01-01T14:00:00.000Z"),
    endTime: new Date("1970-01-01T18:00:00.000Z"),
  },
];

test("available slots honor split working periods and service duration", () => {
  const slots = getAvailableSlots({
    dateValue,
    timezone,
    workingHours,
    durationMinutes: 60,
    now: new Date("2030-01-01T00:00:00.000Z"),
  });

  assert.equal(slots.length, 26);
  assert.equal(getLocalDateValue(slots[0].startAt, timezone), dateValue);
  assert.equal(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(slots[0].startAt),
    "09:00",
  );
  assert.equal(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(slots.at(-1).startAt),
    "17:00",
  );
  assert.ok(slots.every((slot) => slot.endAt - slot.startAt === 60 * 60_000));
  assert.ok(
    slots.every(
      (slot) =>
        !(
          slot.startAt < getLocalDateTime(dateValue, "14:00", timezone) &&
          slot.endAt > getLocalDateTime(dateValue, "13:00", timezone)
        ),
    ),
  );
});

test("available slots exclude existing bookings, time off, and past times", () => {
  const booking = {
    status: "CONFIRMED",
    startAt: getLocalDateTime(dateValue, "09:30", timezone),
    endAt: getLocalDateTime(dateValue, "10:00", timezone),
  };
  const timeOff = {
    startAt: getLocalDateTime(dateValue, "14:00", timezone),
    endAt: getLocalDateTime(dateValue, "15:00", timezone),
  };
  const slots = getAvailableSlots({
    dateValue,
    timezone,
    workingHours,
    bookings: [booking],
    timeOff: [timeOff],
    durationMinutes: 30,
    now: getLocalDateTime(dateValue, "09:00", timezone),
  });

  assert.ok(
    slots.every(
      (slot) =>
        (slot.startAt >= getLocalDateTime(dateValue, "10:00", timezone) &&
        slot.startAt < getLocalDateTime(dateValue, "13:00", timezone)) ||
        slot.startAt >= getLocalDateTime(dateValue, "15:00", timezone),
    ),
  );
});

test("business-day bounds account for daylight-saving offsets", () => {
  const bounds = getBusinessDayBounds("2030-03-31", "Europe/Tallinn");
  assert.equal(bounds.end - bounds.start, 23 * 60 * 60_000);
});

test("invalid calendar dates and daylight-saving gap times are rejected", () => {
  assert.throws(
    () => getLocalDateTime("2030-02-30", "09:00", timezone),
    /INVALID_LOCAL_TIME/,
  );
  assert.throws(
    () => getLocalDateTime("2030-03-31", "03:30", timezone),
    /INVALID_LOCAL_TIME/,
  );
});
