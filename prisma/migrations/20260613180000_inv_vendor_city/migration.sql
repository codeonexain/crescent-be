-- AlterTable
ALTER TABLE "InvVendor" ADD COLUMN "CityID" INTEGER;

-- CreateIndex
CREATE INDEX "InvVendor_CityID_idx" ON "InvVendor"("CityID");

-- AddForeignKey
ALTER TABLE "InvVendor" ADD CONSTRAINT "InvVendor_CityID_fkey" FOREIGN KEY ("CityID") REFERENCES "City"("CityID") ON DELETE SET NULL ON UPDATE CASCADE;
