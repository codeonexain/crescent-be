-- AlterTable
ALTER TABLE "InvItem" ADD COLUMN     "Amount" DECIMAL(12,2),
ADD COLUMN     "Description" TEXT,
ADD COLUMN     "ExpiryDate" TIMESTAMP(3),
ADD COLUMN     "TaxAmount" DECIMAL(12,2),
ADD COLUMN     "TotalAmount" DECIMAL(12,2);
