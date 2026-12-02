ALTER TABLE "businesses"
ADD COLUMN "hero_welcome" VARCHAR(100),
ADD COLUMN "hero_title" VARCHAR(180);

ALTER TABLE "employees"
ADD COLUMN "description" TEXT,
ADD COLUMN "is_deleted" BOOLEAN NOT NULL DEFAULT false;
