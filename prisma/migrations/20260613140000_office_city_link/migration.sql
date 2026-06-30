ALTER TABLE "Office" ADD COLUMN "CityID" INTEGER;

CREATE INDEX "Office_CityID_idx" ON "Office"("CityID");

ALTER TABLE "Office" ADD CONSTRAINT "Office_CityID_fkey" FOREIGN KEY ("CityID") REFERENCES "City"("CityID") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill city from office name where a matching city exists
UPDATE "Office" o
SET "CityID" = c."CityID"
FROM "City" c
WHERE LOWER(TRIM(o."OfficeName")) = LOWER(TRIM(c."CityName"))
  AND o."CityID" IS NULL;
