-- DropForeignKey
ALTER TABLE "InvItem" DROP CONSTRAINT IF EXISTS "InvItem_DefaultStoreID_fkey";

-- DropIndex
DROP INDEX IF EXISTS "InvItem_DefaultStoreID_idx";

-- AlterTable
ALTER TABLE "InvItem" DROP COLUMN IF EXISTS "DefaultStoreID";
