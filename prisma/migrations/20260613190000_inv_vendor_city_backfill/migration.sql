-- Backfill InvVendor.CityID from address when city name appears in the address text.
UPDATE "InvVendor" AS v
SET "CityID" = c."CityID"
FROM "City" AS c
WHERE v."CityID" IS NULL
  AND v."Address" IS NOT NULL
  AND v."Address" ILIKE '%' || c."CityName" || '%';
