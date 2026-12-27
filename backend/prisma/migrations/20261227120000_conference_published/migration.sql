ALTER TABLE "conferences" ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT false;
UPDATE "conferences" SET "published" = true WHERE "status" = 'approved';