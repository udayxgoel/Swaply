-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "InventoryPolicy" AS ENUM ('REQUIRE_AVAILABLE');
CREATE TYPE "ReplacementShipPolicy" AS ENUM ('AFTER_RETURN_RECEIVED');
CREATE TYPE "ExchangeStatus" AS ENUM ('REQUESTED', 'INVENTORY_RESERVED', 'APPROVED', 'RETURN_PENDING', 'RETURN_RECEIVED', 'REPLACEMENT_FULFILLED', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'OUT_OF_STOCK', 'RETURN_REJECTED', 'FAILED');
CREATE TYPE "ExchangeReason" AS ENUM ('TOO_SMALL', 'TOO_LARGE', 'NEED_ANOTHER_SIZE', 'OTHER');
CREATE TYPE "InventoryReservationStatus" AS ENUM ('HELD', 'COMMITTED', 'RELEASED', 'EXPIRED', 'FAILED');
CREATE TYPE "ShipmentStatus" AS ENUM ('PENDING', 'LABEL_CREATED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'CANCELLED');
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL');
CREATE TYPE "NotificationEvent" AS ENUM ('EXCHANGE_REQUESTED', 'EXCHANGE_APPROVED', 'RETURN_INSTRUCTIONS', 'RETURN_RECEIVED', 'REPLACEMENT_SHIPPED', 'EXCHANGE_COMPLETED', 'EXCHANGE_CANCELLED');
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');
CREATE TYPE "ExchangeEventType" AS ENUM ('CREATED', 'STATUS_CHANGED', 'INVENTORY_CHECKED', 'INVENTORY_RESERVED', 'INVENTORY_RELEASED', 'RETURN_UPDATED', 'REPLACEMENT_UPDATED', 'NOTIFICATION_QUEUED', 'NOTIFICATION_SENT', 'WEBHOOK_RECEIVED', 'NOTE_ADDED');
CREATE TYPE "ActorType" AS ENUM ('CUSTOMER', 'MERCHANT', 'SHOPIFY', 'SYSTEM');

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "scope" TEXT,
    "expires" TIMESTAMP(3),
    "accessToken" TEXT NOT NULL,
    "userId" BIGINT,
    "firstName" TEXT,
    "lastName" TEXT,
    "email" TEXT,
    "accountOwner" BOOLEAN NOT NULL DEFAULT false,
    "locale" TEXT,
    "collaborator" BOOLEAN DEFAULT false,
    "emailVerified" BOOLEAN DEFAULT false,
    "refreshToken" TEXT,
    "refreshTokenExpires" TIMESTAMP(3),
    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Shop" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "currencyCode" TEXT,
    "exchangeWindowDays" INTEGER NOT NULL DEFAULT 30,
    "reservationTtlHours" INTEGER NOT NULL DEFAULT 72,
    "inventoryPolicy" "InventoryPolicy" NOT NULL DEFAULT 'REQUIRE_AVAILABLE',
    "replacementShipPolicy" "ReplacementShipPolicy" NOT NULL DEFAULT 'AFTER_RETURN_RECEIVED',
    "returnShippingPolicy" TEXT NOT NULL DEFAULT 'Merchant-defined return shipping instructions',
    "brandAccentColor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Shop_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "shopifyCustomerId" TEXT,
    "email" TEXT,
    "firstName" TEXT,
    "lastName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Exchange" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "customerId" TEXT,
    "shopifyOrderId" TEXT NOT NULL,
    "shopifyOrderName" TEXT,
    "shopifyReturnId" TEXT,
    "status" "ExchangeStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason" "ExchangeReason" NOT NULL,
    "reasonNote" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Exchange_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExchangeItem" (
    "id" TEXT NOT NULL,
    "exchangeId" TEXT NOT NULL,
    "shopifyLineItemId" TEXT NOT NULL,
    "originalProductId" TEXT NOT NULL,
    "originalVariantId" TEXT NOT NULL,
    "originalInventoryItemId" TEXT,
    "originalTitle" TEXT NOT NULL,
    "originalVariantTitle" TEXT,
    "originalSku" TEXT,
    "originalImageUrl" TEXT,
    "originalSize" TEXT,
    "requestedVariantId" TEXT NOT NULL,
    "requestedInventoryItemId" TEXT,
    "requestedVariantTitle" TEXT,
    "requestedSize" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "priceDifferenceCents" INTEGER NOT NULL DEFAULT 0,
    "currencyCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExchangeItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InventoryReservation" (
    "id" TEXT NOT NULL,
    "exchangeId" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "shopifyVariantId" TEXT NOT NULL,
    "shopifyInventoryItemId" TEXT,
    "quantity" INTEGER NOT NULL,
    "status" "InventoryReservationStatus" NOT NULL DEFAULT 'HELD',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "releasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InventoryReservation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReturnShipment" (
    "id" TEXT NOT NULL,
    "exchangeId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerShipmentId" TEXT,
    "labelUrl" TEXT,
    "trackingNumber" TEXT,
    "trackingUrl" TEXT,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReturnShipment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ReplacementShipment" (
    "id" TEXT NOT NULL,
    "exchangeId" TEXT NOT NULL,
    "shopifyFulfillmentId" TEXT,
    "trackingNumber" TEXT,
    "trackingUrl" TEXT,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ReplacementShipment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "exchangeId" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'EMAIL',
    "event" "NotificationEvent" NOT NULL,
    "recipient" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "providerId" TEXT,
    "errorMessage" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExchangeEvent" (
    "id" TEXT NOT NULL,
    "exchangeId" TEXT NOT NULL,
    "type" "ExchangeEventType" NOT NULL,
    "fromStatus" "ExchangeStatus",
    "toStatus" "ExchangeStatus",
    "actorType" "ActorType" NOT NULL,
    "actorId" TEXT,
    "message" TEXT,
    "metadata" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExchangeEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExchangeSetting" (
    "id" TEXT NOT NULL,
    "shopId" TEXT NOT NULL,
    "eligibleProductQuery" TEXT,
    "eligibleReasons" TEXT[] DEFAULT ARRAY['TOO_SMALL', 'TOO_LARGE', 'NEED_ANOTHER_SIZE', 'OTHER']::TEXT[],
    "customerMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExchangeSetting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CustomerExchangeLink" (
    "id" TEXT NOT NULL,
    "exchangeId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerExchangeLink_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX "Session_shop_idx" ON "Session"("shop");
CREATE UNIQUE INDEX "Shop_shopDomain_key" ON "Shop"("shopDomain");
CREATE INDEX "Customer_shopId_idx" ON "Customer"("shopId");
CREATE INDEX "Customer_email_idx" ON "Customer"("email");
CREATE UNIQUE INDEX "Customer_shopId_shopifyCustomerId_key" ON "Customer"("shopId", "shopifyCustomerId");
CREATE INDEX "Exchange_shopId_status_idx" ON "Exchange"("shopId", "status");
CREATE INDEX "Exchange_shopId_createdAt_idx" ON "Exchange"("shopId", "createdAt");
CREATE INDEX "Exchange_shopifyOrderId_idx" ON "Exchange"("shopifyOrderId");
CREATE INDEX "ExchangeItem_exchangeId_idx" ON "ExchangeItem"("exchangeId");
CREATE INDEX "ExchangeItem_requestedVariantId_idx" ON "ExchangeItem"("requestedVariantId");
CREATE INDEX "InventoryReservation_shopId_shopifyVariantId_status_idx" ON "InventoryReservation"("shopId", "shopifyVariantId", "status");
CREATE INDEX "InventoryReservation_expiresAt_idx" ON "InventoryReservation"("expiresAt");
CREATE UNIQUE INDEX "ReturnShipment_exchangeId_key" ON "ReturnShipment"("exchangeId");
CREATE UNIQUE INDEX "ReplacementShipment_exchangeId_key" ON "ReplacementShipment"("exchangeId");
CREATE INDEX "Notification_exchangeId_idx" ON "Notification"("exchangeId");
CREATE INDEX "Notification_status_idx" ON "Notification"("status");
CREATE INDEX "ExchangeEvent_exchangeId_createdAt_idx" ON "ExchangeEvent"("exchangeId", "createdAt");
CREATE UNIQUE INDEX "ExchangeEvent_exchangeId_idempotencyKey_key" ON "ExchangeEvent"("exchangeId", "idempotencyKey");
CREATE UNIQUE INDEX "ExchangeSetting_shopId_key" ON "ExchangeSetting"("shopId");
CREATE UNIQUE INDEX "CustomerExchangeLink_tokenHash_key" ON "CustomerExchangeLink"("tokenHash");
CREATE INDEX "CustomerExchangeLink_exchangeId_idx" ON "CustomerExchangeLink"("exchangeId");
CREATE INDEX "CustomerExchangeLink_expiresAt_idx" ON "CustomerExchangeLink"("expiresAt");

-- Foreign keys
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Exchange" ADD CONSTRAINT "Exchange_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Exchange" ADD CONSTRAINT "Exchange_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ExchangeItem" ADD CONSTRAINT "ExchangeItem_exchangeId_fkey" FOREIGN KEY ("exchangeId") REFERENCES "Exchange"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InventoryReservation" ADD CONSTRAINT "InventoryReservation_exchangeId_fkey" FOREIGN KEY ("exchangeId") REFERENCES "Exchange"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReturnShipment" ADD CONSTRAINT "ReturnShipment_exchangeId_fkey" FOREIGN KEY ("exchangeId") REFERENCES "Exchange"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReplacementShipment" ADD CONSTRAINT "ReplacementShipment_exchangeId_fkey" FOREIGN KEY ("exchangeId") REFERENCES "Exchange"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_exchangeId_fkey" FOREIGN KEY ("exchangeId") REFERENCES "Exchange"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExchangeEvent" ADD CONSTRAINT "ExchangeEvent_exchangeId_fkey" FOREIGN KEY ("exchangeId") REFERENCES "Exchange"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExchangeSetting" ADD CONSTRAINT "ExchangeSetting_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerExchangeLink" ADD CONSTRAINT "CustomerExchangeLink_exchangeId_fkey" FOREIGN KEY ("exchangeId") REFERENCES "Exchange"("id") ON DELETE CASCADE ON UPDATE CASCADE;

