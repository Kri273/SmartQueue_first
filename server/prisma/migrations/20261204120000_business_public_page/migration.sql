ALTER TABLE "businesses"
ADD COLUMN "description" TEXT,
ADD COLUMN "address" VARCHAR(255),
ADD COLUMN "contact_phone" VARCHAR(40),
ADD COLUMN "contact_email" VARCHAR(320),
ADD COLUMN "logo_image_url" VARCHAR(2048),
ADD COLUMN "cover_image_url" VARCHAR(2048),
ADD COLUMN "gallery_image_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "primary_color" CHAR(7) NOT NULL DEFAULT '#172e54',
ADD COLUMN "accent_color" CHAR(7) NOT NULL DEFAULT '#2663eb';
