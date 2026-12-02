-- Reference SQL from before the overlap rule was added to the migration chain.
-- Use the tracked migration for bookings_no_employee_overlap.

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_valid_time"
  CHECK ("start_at" < "end_at");

ALTER TABLE "services"
  ADD CONSTRAINT "services_positive_duration"
  CHECK ("duration_minutes" > 0);

ALTER TABLE "services"
  ADD CONSTRAINT "services_nonnegative_price"
  CHECK ("price" >= 0);

ALTER TABLE "working_hours"
  ADD CONSTRAINT "working_hours_valid_day"
  CHECK ("day_of_week" BETWEEN 0 AND 6);

ALTER TABLE "working_hours"
  ADD CONSTRAINT "working_hours_valid_time"
  CHECK ("start_time" < "end_time");

ALTER TABLE "time_off"
  ADD CONSTRAINT "time_off_valid_time"
  CHECK ("start_at" < "end_at");

ALTER TABLE "waitlist_entries"
  ADD CONSTRAINT "waitlist_valid_preferred_time"
  CHECK ("preferred_start_at" < "preferred_end_at");

-- [) means the start is included and the end is excluded:
-- a booking can start exactly when the previous booking ends.
-- PENDING and CONFIRMED bookings reserve the employee's time.
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_no_employee_overlap"
  EXCLUDE USING gist (
    "employee_id" WITH =,
    tstzrange("start_at", "end_at", '[)') WITH &&
  )
  WHERE ("status" IN ('PENDING', 'CONFIRMED'));
