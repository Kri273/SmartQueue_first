BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Older installations may already have applied this rule from the standalone SQL.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'bookings'::regclass
      AND conname = 'bookings_no_employee_overlap'
      AND contype = 'x'
  ) THEN
    ALTER TABLE "bookings"
      ADD CONSTRAINT "bookings_no_employee_overlap"
      EXCLUDE USING gist (
        "employee_id" WITH =,
        tstzrange("start_at", "end_at", '[)') WITH &&
      )
      WHERE ("status" IN ('PENDING', 'CONFIRMED'));
  END IF;
END;
$$;

COMMIT;
