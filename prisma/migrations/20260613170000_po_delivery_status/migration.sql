-- CreateEnum
CREATE TYPE "InvPoDeliveryStatus" AS ENUM ('PENDING', 'IN_TRANSIT', 'DELIVERED');

-- AlterTable
ALTER TABLE "InvPurchaseOrder" ADD COLUMN "DeliveryStatus" "InvPoDeliveryStatus" NOT NULL DEFAULT 'PENDING';

-- Backfill from existing GRNs
UPDATE "InvPurchaseOrder" po
SET "DeliveryStatus" = 'DELIVERED'
WHERE EXISTS (
  SELECT 1
  FROM "InvGRN" g
  WHERE g."PurchaseOrderID" = po."PurchaseOrderID"
    AND g."Status" = 'CONFIRMED'
);

UPDATE "InvPurchaseOrder" po
SET "DeliveryStatus" = 'IN_TRANSIT'
WHERE po."DeliveryStatus" = 'PENDING'
  AND EXISTS (
    SELECT 1
    FROM "InvGRN" g
    WHERE g."PurchaseOrderID" = po."PurchaseOrderID"
      AND g."Status" = 'DRAFT'
  );

-- CreateIndex
CREATE INDEX "InvPurchaseOrder_DeliveryStatus_idx" ON "InvPurchaseOrder"("DeliveryStatus");
