-- AlterTable
ALTER TABLE "User" ADD COLUMN     "bookingConfirmations" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "branchAlerts" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "queueReminders" BOOLEAN NOT NULL DEFAULT true;
