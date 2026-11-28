-- Penyelarasan BMC & Rencana Usaha Teknologi:
-- On-Demand Pickup, Live Tracking Kurir, QR Dinamis, Pencairan Saldo (Withdrawals),
-- Promo Bonus Saldo Awal / Referral, Inventory Sorting Hub, Penjualan Off-Taker, & PostgreSQL Trigger Saldo.

-- CreateEnum
CREATE TYPE "deposit_method" AS ENUM ('dropoff', 'pickup');

-- CreateEnum
CREATE TYPE "pickup_status" AS ENUM ('menunggu_kurir', 'menuju_lokasi', 'tiba_di_lokasi', 'selesai_jemput');

-- CreateEnum
CREATE TYPE "withdrawal_channel" AS ENUM ('gopay', 'ovo', 'shopeepay', 'bank_transfer');

-- CreateEnum
CREATE TYPE "withdrawal_status" AS ENUM ('pending', 'processing', 'success', 'failed');

-- CreateEnum
CREATE TYPE "promo_type" AS ENUM ('welcome_bonus', 'referral_bonus');

-- AlterTable users
ALTER TABLE "users"
ADD COLUMN "referral_code" VARCHAR(20),
ADD COLUMN "referred_by_id" UUID;

CREATE UNIQUE INDEX "users_referral_code_key" ON "users"("referral_code");

ALTER TABLE "users"
ADD CONSTRAINT "users_referred_by_id_fkey"
FOREIGN KEY ("referred_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable deposits
ALTER TABLE "deposits"
ADD COLUMN "deposit_method" "deposit_method" NOT NULL DEFAULT 'dropoff',
ADD COLUMN "pickup_status" "pickup_status",
ADD COLUMN "courier_id" UUID,
ADD COLUMN "pickup_address" TEXT,
ADD COLUMN "pickup_latitude" DECIMAL(9,6),
ADD COLUMN "pickup_longitude" DECIMAL(9,6),
ADD COLUMN "pickup_notes" TEXT,
ADD COLUMN "scheduled_pickup_at" TIMESTAMPTZ(6),
ADD COLUMN "pickup_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "qr_token" VARCHAR(100),
ADD COLUMN "qr_expires_at" TIMESTAMPTZ(6);

CREATE UNIQUE INDEX "deposits_qr_token_key" ON "deposits"("qr_token");
CREATE INDEX "deposits_courier_id_pickup_status_idx" ON "deposits"("courier_id", "pickup_status");

ALTER TABLE "deposits"
ADD CONSTRAINT "deposits_courier_id_fkey"
FOREIGN KEY ("courier_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "deposits"
ADD CONSTRAINT "deposits_pickup_fee_check" CHECK ("pickup_fee" >= 0);

-- AlterTable transactions
ALTER TABLE "transactions"
ADD COLUMN "pickup_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN "net_value" DECIMAL(14,2) NOT NULL DEFAULT 0;

UPDATE "transactions"
SET "net_value" = GREATEST(0, "total_value" - "pickup_fee");

-- CreateTable pickup_trackings
CREATE TABLE "pickup_trackings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "deposit_id" UUID NOT NULL,
    "courier_id" UUID,
    "status" "pickup_status" NOT NULL,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "eta_minutes" INTEGER,
    "note" TEXT,
    "is_simulated" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pickup_trackings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "pickup_trackings_deposit_id_created_at_idx" ON "pickup_trackings"("deposit_id", "created_at" DESC);

ALTER TABLE "pickup_trackings"
ADD CONSTRAINT "pickup_trackings_deposit_id_fkey"
FOREIGN KEY ("deposit_id") REFERENCES "deposits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "pickup_trackings"
ADD CONSTRAINT "pickup_trackings_courier_id_fkey"
FOREIGN KEY ("courier_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable withdrawals
CREATE TABLE "withdrawals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "channel" "withdrawal_channel" NOT NULL,
    "account_number" VARCHAR(60) NOT NULL,
    "account_name" VARCHAR(120) NOT NULL,
    "status" "withdrawal_status" NOT NULL DEFAULT 'pending',
    "idempotency_key" VARCHAR(100),
    "provider_ref" VARCHAR(100),
    "is_simulated" BOOLEAN NOT NULL DEFAULT true,
    "failure_reason" TEXT,
    "processed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "withdrawals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "withdrawals_idempotency_key_key" ON "withdrawals"("idempotency_key");
CREATE INDEX "withdrawals_user_id_created_at_idx" ON "withdrawals"("user_id", "created_at" DESC);

ALTER TABLE "withdrawals"
ADD CONSTRAINT "withdrawals_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "withdrawals"
ADD CONSTRAINT "withdrawals_amount_check" CHECK ("amount" > 0);

-- CreateTable promo_claims
CREATE TABLE "promo_claims" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "promo_type" "promo_type" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "reference_code" VARCHAR(40) NOT NULL DEFAULT 'DEFAULT',
    "is_simulated" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promo_claims_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "promo_claims_user_id_promo_type_reference_code_key" ON "promo_claims"("user_id", "promo_type", "reference_code");
CREATE INDEX "promo_claims_user_id_created_at_idx" ON "promo_claims"("user_id", "created_at" DESC);

ALTER TABLE "promo_claims"
ADD CONSTRAINT "promo_claims_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "promo_claims"
ADD CONSTRAINT "promo_claims_amount_check" CHECK ("amount" > 0);

-- CreateTable sorting_hub_stocks
CREATE TABLE "sorting_hub_stocks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "unit_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "available_weight" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sorting_hub_stocks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "sorting_hub_stocks_unit_id_category_id_key" ON "sorting_hub_stocks"("unit_id", "category_id");

ALTER TABLE "sorting_hub_stocks"
ADD CONSTRAINT "sorting_hub_stocks_unit_id_fkey"
FOREIGN KEY ("unit_id") REFERENCES "bank_sampah_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "sorting_hub_stocks"
ADD CONSTRAINT "sorting_hub_stocks_category_id_fkey"
FOREIGN KEY ("category_id") REFERENCES "waste_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "sorting_hub_stocks"
ADD CONSTRAINT "sorting_hub_stocks_weight_check" CHECK ("available_weight" >= 0);

-- CreateTable offtaker_sales
CREATE TABLE "offtaker_sales" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "unit_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "offtaker_name" VARCHAR(150) NOT NULL,
    "weight_kg" DECIMAL(12,3) NOT NULL,
    "sell_price_per_kg" DECIMAL(12,2) NOT NULL,
    "total_revenue" DECIMAL(14,2) NOT NULL,
    "avg_buy_price_per_kg" DECIMAL(12,2),
    "estimated_margin" DECIMAL(14,2),
    "sold_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by" UUID NOT NULL,
    "is_simulated" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offtaker_sales_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "offtaker_sales_unit_id_sold_at_idx" ON "offtaker_sales"("unit_id", "sold_at" DESC);

ALTER TABLE "offtaker_sales"
ADD CONSTRAINT "offtaker_sales_unit_id_fkey"
FOREIGN KEY ("unit_id") REFERENCES "bank_sampah_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "offtaker_sales"
ADD CONSTRAINT "offtaker_sales_category_id_fkey"
FOREIGN KEY ("category_id") REFERENCES "waste_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "offtaker_sales"
ADD CONSTRAINT "offtaker_sales_recorded_by_fkey"
FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "offtaker_sales"
ADD CONSTRAINT "offtaker_sales_weight_check" CHECK ("weight_kg" > 0);

-- PostgreSQL Trigger: Otomatisasi pembaruan users.saldo saat transaksi, promo, atau penarikan berubah.
CREATE OR REPLACE FUNCTION "recalculate_user_saldo"("target_user_id" UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE "users"
  SET "saldo" = GREATEST(
    0,
    COALESCE((
      SELECT SUM("net_value")
      FROM "transactions"
      WHERE "customer_id" = "target_user_id" AND "status" IN ('active', 'corrected')
    ), 0)
    + COALESCE((
      SELECT SUM("amount")
      FROM "promo_claims"
      WHERE "user_id" = "target_user_id"
    ), 0)
    - COALESCE((
      SELECT SUM("amount")
      FROM "withdrawals"
      WHERE "user_id" = "target_user_id" AND "status" IN ('pending', 'processing', 'success')
    ), 0)
  )
  WHERE "id" = "target_user_id";
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION "trg_sync_saldo_from_transactions"()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM "recalculate_user_saldo"(OLD."customer_id");
  ELSE
    PERFORM "recalculate_user_saldo"(NEW."customer_id");
    IF TG_OP = 'UPDATE' AND OLD."customer_id" IS DISTINCT FROM NEW."customer_id" THEN
      PERFORM "recalculate_user_saldo"(OLD."customer_id");
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "transactions_sync_saldo_trg"
AFTER INSERT OR UPDATE OR DELETE ON "transactions"
FOR EACH ROW EXECUTE FUNCTION "trg_sync_saldo_from_transactions"();

CREATE OR REPLACE FUNCTION "trg_sync_saldo_from_user_ledger"()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM "recalculate_user_saldo"(OLD."user_id");
  ELSE
    PERFORM "recalculate_user_saldo"(NEW."user_id");
    IF TG_OP = 'UPDATE' AND OLD."user_id" IS DISTINCT FROM NEW."user_id" THEN
      PERFORM "recalculate_user_saldo"(OLD."user_id");
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "withdrawals_sync_saldo_trg"
AFTER INSERT OR UPDATE OR DELETE ON "withdrawals"
FOR EACH ROW EXECUTE FUNCTION "trg_sync_saldo_from_user_ledger"();

CREATE TRIGGER "promo_claims_sync_saldo_trg"
AFTER INSERT OR UPDATE OR DELETE ON "promo_claims"
FOR EACH ROW EXECUTE FUNCTION "trg_sync_saldo_from_user_ledger"();
