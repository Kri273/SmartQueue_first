ALTER TABLE "bookings"
  ALTER COLUMN "customer_id" DROP NOT NULL,
  ALTER COLUMN "customer_name" DROP NOT NULL;

CREATE INDEX "bookings_retention_end_at_idx"
  ON "bookings" ("end_at", "id")
  WHERE "customer_id" IS NOT NULL;
