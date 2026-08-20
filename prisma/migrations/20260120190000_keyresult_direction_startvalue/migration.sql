-- Add direction + baseline fields to support inverted key results (lower is better)
ALTER TABLE "KeyResult"
ADD COLUMN     "direction" TEXT NOT NULL DEFAULT 'increase',
ADD COLUMN     "startValue" DOUBLE PRECISION;


