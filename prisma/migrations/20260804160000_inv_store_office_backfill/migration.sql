-- Backfill InvStore.OfficeID from any related purchase request office, else first office.
UPDATE "InvStore" s
SET "OfficeID" = COALESCE(
  (
    SELECT pr."OfficeID"
    FROM "InvPurchaseRequest" pr
    WHERE pr."StoreID" = s."StoreID"
      AND pr."OfficeID" IS NOT NULL
    ORDER BY pr."PurchaseRequestID" DESC
    LIMIT 1
  ),
  (SELECT o."OfficeID" FROM "Office" o ORDER BY o."OfficeID" ASC LIMIT 1)
)
WHERE s."OfficeID" IS NULL;
