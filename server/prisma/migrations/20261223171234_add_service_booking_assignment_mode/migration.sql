-- CreateEnum
CREATE TYPE "BookingAssignmentMode" AS ENUM ('NAMED_ONLY', 'BOTH', 'AUTO_ONLY');

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "booking_assignment_mode" "BookingAssignmentMode" NOT NULL DEFAULT 'BOTH';
