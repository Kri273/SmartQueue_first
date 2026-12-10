BEGIN;

ALTER TABLE "bookings" ADD COLUMN "customer_name" VARCHAR(160);

UPDATE "bookings" AS booking
SET "customer_name" = customer."name"
FROM "customers" AS customer
WHERE booking."customer_id" = customer."id";

ALTER TABLE "bookings" ALTER COLUMN "customer_name" SET NOT NULL;

COMMIT;
