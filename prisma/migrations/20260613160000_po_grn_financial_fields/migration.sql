-- Purchase order header financial fields
ALTER TABLE "InvPurchaseOrder"
  ADD COLUMN IF NOT EXISTS "TaxAmount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "ShippingCost" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "DiscountAmount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "ExpectedDeliveryDate" TIMESTAMP(3);

-- GRN line unit price
ALTER TABLE "InvGRNLine"
  ADD COLUMN IF NOT EXISTS "UnitPrice" DECIMAL(12,2);
