-- CreateTable
CREATE TABLE "InvSubCategory" (
    "SubCategoryID" SERIAL NOT NULL,
    "CategoryID" INTEGER NOT NULL,
    "SubCategoryName" TEXT NOT NULL,
    "IsActive" BOOLEAN NOT NULL DEFAULT true,
    "CreatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "UpdatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvSubCategory_pkey" PRIMARY KEY ("SubCategoryID")
);

-- AlterTable
ALTER TABLE "InvItem"
ADD COLUMN IF NOT EXISTS "SubCategoryID" INTEGER,
ADD COLUMN IF NOT EXISTS "SSNSIDN" TEXT;

-- AlterTable
ALTER TABLE "InvPurchaseOrder"
ADD COLUMN IF NOT EXISTS "ShipToOfficeID" INTEGER,
ADD COLUMN IF NOT EXISTS "ShipToStoreID" INTEGER;

-- AlterTable
ALTER TABLE "InvGRN"
ADD COLUMN IF NOT EXISTS "OfficeID" INTEGER,
ADD COLUMN IF NOT EXISTS "InvoicePeriodDays" INTEGER;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InvSubCategory_CategoryID_idx" ON "InvSubCategory"("CategoryID");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InvSubCategory_CategoryID_SubCategoryName_key" ON "InvSubCategory"("CategoryID", "SubCategoryName");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InvItem_SubCategoryID_idx" ON "InvItem"("SubCategoryID");

-- AddForeignKey
ALTER TABLE "InvSubCategory" ADD CONSTRAINT "InvSubCategory_CategoryID_fkey" FOREIGN KEY ("CategoryID") REFERENCES "InvCategory"("CategoryID") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvItem" ADD CONSTRAINT "InvItem_SubCategoryID_fkey" FOREIGN KEY ("SubCategoryID") REFERENCES "InvSubCategory"("SubCategoryID") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvPurchaseOrder" ADD CONSTRAINT "InvPurchaseOrder_ShipToOfficeID_fkey" FOREIGN KEY ("ShipToOfficeID") REFERENCES "Office"("OfficeID") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvPurchaseOrder" ADD CONSTRAINT "InvPurchaseOrder_ShipToStoreID_fkey" FOREIGN KEY ("ShipToStoreID") REFERENCES "InvStore"("StoreID") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvGRN" ADD CONSTRAINT "InvGRN_OfficeID_fkey" FOREIGN KEY ("OfficeID") REFERENCES "Office"("OfficeID") ON DELETE SET NULL ON UPDATE CASCADE;
