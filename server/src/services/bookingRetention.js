const prisma = require("../utils/prisma");

const hour = 60 * 60 * 1000;
const retentionPeriod = 90 * 24 * hour;
const batchSize = 250;

async function removeExpiredBookingData(now = new Date()) {
  const cutoff = new Date(now.getTime() - retentionPeriod);
  let processed = 0;
  let count;

  do {
    count = await prisma.$transaction(async (tx) => {
      const expired = await tx.$queryRaw`
        SELECT id, customer_id AS "customerId"
        FROM bookings
        WHERE customer_id IS NOT NULL AND end_at <= ${cutoff}
        ORDER BY end_at, id
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
      if (!expired.length) return 0;

      const bookingIds = expired.map(({ id }) => id);
      const customerIds = [...new Set(expired.map(({ customerId }) => customerId))];
      await tx.booking.updateMany({
        where: { id: { in: bookingIds } },
        data: { customerId: null, customerName: null, customerNotes: null, internalNotes: null },
      });
      await tx.notification.deleteMany({ where: { bookingId: { in: bookingIds } } });

      // Recheck remaining links after locking the profiles, including bookings created during cleanup.
      await tx.$queryRaw`
        SELECT id FROM customers
        WHERE id = ANY(${customerIds}::uuid[])
        ORDER BY id FOR UPDATE
      `;
      await tx.customer.deleteMany({
        where: {
          id: { in: customerIds },
          userId: null,
          bookings: { none: {} },
          waitlistEntries: { none: {} },
        },
      });
      return expired.length;
    });
    processed += count;
  } while (count === batchSize);

  return processed;
}

function startBookingRetention() {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try {
      await removeExpiredBookingData();
    } catch (error) {
      console.error("Booking data cleanup failed.", error);
    } finally {
      running = false;
    }
  }

  void run();
  const timer = setInterval(run, hour);
  timer.unref();
  return () => clearInterval(timer);
}

module.exports = { removeExpiredBookingData, startBookingRetention };
