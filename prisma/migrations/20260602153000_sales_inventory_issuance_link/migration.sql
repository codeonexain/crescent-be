-- AlterTable
ALTER TABLE "SaleOperationsAssignment" ADD COLUMN IF NOT EXISTS "DeviceIMEI" TEXT;
ALTER TABLE "SaleOperationsAssignment" ADD COLUMN IF NOT EXISTS "IssuanceID" INTEGER;

-- AlterTable
ALTER TABLE "InvIssuance" ADD COLUMN IF NOT EXISTS "SaleID" INTEGER;
ALTER TABLE "InvIssuance" ADD COLUMN IF NOT EXISTS "SourceReference" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SaleOperationsAssignment_IssuanceID_key" ON "SaleOperationsAssignment"("IssuanceID");
CREATE UNIQUE INDEX IF NOT EXISTS "InvIssuance_SaleID_key" ON "InvIssuance"("SaleID");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "SaleOperationsAssignment" ADD CONSTRAINT "SaleOperationsAssignment_IssuanceID_fkey" FOREIGN KEY ("IssuanceID") REFERENCES "InvIssuance"("IssuanceID") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "InvIssuance" ADD CONSTRAINT "InvIssuance_SaleID_fkey" FOREIGN KEY ("SaleID") REFERENCES "Sale"("SaleID") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
