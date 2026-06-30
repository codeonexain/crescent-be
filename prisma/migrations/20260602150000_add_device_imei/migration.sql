-- AlterTable
ALTER TABLE "Device" ADD COLUMN "IMEI" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Device_IMEI_key" ON "Device"("IMEI");
