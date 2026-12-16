-- PRD Eco Trade v2.0: checklist sampah kering (FR-08) + foto bukti opsional
ALTER TABLE "deposits"
  ADD COLUMN "dry_waste_confirmed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "waste_photo_url" TEXT;
