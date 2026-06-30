-- Organization setup connectivity: store↔office, catalog↔inventory, PR↔office FK

ALTER TABLE "InvStore" ADD COLUMN "OfficeID" INTEGER;

ALTER TABLE "Device" ADD COLUMN "InvItemID" INTEGER;
ALTER TABLE "SIM" ADD COLUMN "InvItemID" INTEGER;
ALTER TABLE "Accessory" ADD COLUMN "InvItemID" INTEGER;

CREATE INDEX "InvStore_OfficeID_idx" ON "InvStore"("OfficeID");
CREATE INDEX "Device_InvItemID_idx" ON "Device"("InvItemID");
CREATE INDEX "SIM_InvItemID_idx" ON "SIM"("InvItemID");
CREATE INDEX "Accessory_InvItemID_idx" ON "Accessory"("InvItemID");
CREATE INDEX "InvPurchaseRequest_OfficeID_idx" ON "InvPurchaseRequest"("OfficeID");

ALTER TABLE "InvStore" ADD CONSTRAINT "InvStore_OfficeID_fkey" FOREIGN KEY ("OfficeID") REFERENCES "Office"("OfficeID") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Device" ADD CONSTRAINT "Device_InvItemID_fkey" FOREIGN KEY ("InvItemID") REFERENCES "InvItem"("ItemID") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SIM" ADD CONSTRAINT "SIM_InvItemID_fkey" FOREIGN KEY ("InvItemID") REFERENCES "InvItem"("ItemID") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Accessory" ADD CONSTRAINT "Accessory_InvItemID_fkey" FOREIGN KEY ("InvItemID") REFERENCES "InvItem"("ItemID") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "InvPurchaseRequest" ADD CONSTRAINT "InvPurchaseRequest_OfficeID_fkey" FOREIGN KEY ("OfficeID") REFERENCES "Office"("OfficeID") ON DELETE SET NULL ON UPDATE CASCADE;
