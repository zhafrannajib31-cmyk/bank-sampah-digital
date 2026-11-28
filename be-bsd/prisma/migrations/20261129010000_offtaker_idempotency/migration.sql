-- BSD-116: kunci idempotensi untuk pencatatan penjualan off-taker.
ALTER TABLE "offtaker_sales" ADD COLUMN "idempotency_key" VARCHAR(100);

CREATE UNIQUE INDEX "offtaker_sales_idempotency_key_key" ON "offtaker_sales"("idempotency_key");
