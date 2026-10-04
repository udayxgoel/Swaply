import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useState } from "react";
import { Form, useActionData, useLoaderData } from "react-router";
import type { ExchangeReason } from "@prisma/client";

import db from "../db.server";
import { submitCustomerExchange } from "../features/exchanges/service.server";
import { hashPublicToken } from "../services/security/token.server";
import { getProductVariantsForExchange } from "../services/shopify/products.server";

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const token = params.token;

  if (!token) {
    throw new Response("Exchange link not found", { status: 404 });
  }

  const link = await db.customerExchangeLink.findUnique({
    where: { tokenHash: hashPublicToken(token) },
    include: {
      exchange: {
        include: {
          items: true,
          shop: true,
        },
      },
    },
  });

  if (!link || link.expiresAt.getTime() < Date.now()) {
    throw new Response("Exchange link expired or invalid", { status: 410 });
  }

  const exchange = link.exchange;
  const item = exchange.items[0];

  let productVariants: {
    id: string;
    title: string;
    size: string | null;
    availableForSale: boolean;
    totalInventory: number;
    price: string;
  }[] = [];
  let productOptions: { name: string; values: string[] }[] = [];

  if (item?.originalProductId) {
    const productData = await getProductVariantsForExchange(
      exchange.shop.shopDomain,
      item.originalProductId,
    );
    if (productData) {
      productVariants = productData.variants;
      productOptions = productData.options || [];
    }
  }

  return { exchange, item, productVariants, productOptions };
};

export const action = async ({ params, request }: ActionFunctionArgs) => {
  const token = params.token;

  if (!token) {
    return { ok: false, error: "Exchange token missing" };
  }

  const formData = await request.formData();
  const reason = (formData.get("reason") as ExchangeReason) || "NEED_ANOTHER_SIZE";
  const reasonNote = String(formData.get("reasonNote") ?? "").trim();
  const requestedVariantId = String(formData.get("requestedVariantId") ?? "").trim();

  if (!requestedVariantId) {
    return { ok: false, error: "Please select your desired replacement option." };
  }

  const result = await submitCustomerExchange({
    token,
    reason,
    reasonNote,
    requestedVariantId,
  });

  return result;
};

function formatMoney(amount: number, currencyCode = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode || "USD",
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

export default function CustomerExchange() {
  const { exchange, item, productVariants, productOptions } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ ok: boolean; error?: string }>();

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    item?.requestedVariantId || "",
  );
  const [selectedReason, setSelectedReason] = useState<string>("NEED_ANOTHER_SIZE");

  const selectedVariant = productVariants.find((v) => v.id === selectedVariantId);
  const originalVariant = productVariants.find((v) => v.id === item?.originalVariantId);
  const isCompleted = exchange.status !== "REQUESTED" || actionData?.ok;

  // Determine dynamic option name (e.g. Size, Color, Option)
  const primaryOption = productOptions.find(
    (opt) => opt.name.toLowerCase() !== "title",
  ) || productOptions[0];

  const rawOptionName = primaryOption ? primaryOption.name : (item?.originalSize ? "Size" : "Option");
  const optionName = rawOptionName.toLowerCase() === "title" ? "Option" : rawOptionName;
  const optionNameLower = optionName.toLowerCase();

  // Price calculations
  const currencyCode = item?.currencyCode || exchange.shop?.currencyCode || "USD";
  const originalPrice = originalVariant ? parseFloat(originalVariant.price) : 0;
  const selectedPrice = selectedVariant ? parseFloat(selectedVariant.price) : 0;
  const priceDiff = selectedVariant && originalVariant ? selectedPrice - originalPrice : 0;

  // Deadline calculation
  const exchangeWindowDays = exchange.shop.exchangeWindowDays || 30;
  const windowDeadline = new Date(exchange.createdAt);
  windowDeadline.setDate(windowDeadline.getDate() + exchangeWindowDays);
  const formattedDeadline = windowDeadline.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const storeName = exchange.shop.name || "Store";

  return (
    <div className="portal-container">
      {/* Merchant / Store Branding Header */}
      <header className="portal-header">
        <div className="store-identity">
          <span className="store-name">{storeName}</span>
        </div>
        <h1 className="portal-title">Item Exchange Request</h1>
        <p className="portal-subtitle">
          Easily exchange items from order {exchange.shopifyOrderName || `#${exchange.shopifyOrderId}`}.
        </p>
      </header>

      <main className="portal-card">
        {isCompleted ? (
          <div className="success-container">
            <div className="success-badge">✓</div>
            <h2 style={{ fontSize: "20px", fontWeight: 600, color: "#202223", margin: "0 0 8px 0" }}>
              Exchange Request Confirmed
            </h2>
            <p style={{ fontSize: "14px", color: "#6d7175", margin: "0 0 24px 0" }}>
              Your replacement item ({selectedVariant?.size || item?.requestedSize || "Selected Variant"}) has been secured for order {exchange.shopifyOrderName || `#${exchange.shopifyOrderId}`}.
            </p>

            <div
              style={{
                background: "#fafafa",
                border: "1px solid #e1e3e5",
                borderRadius: "6px",
                padding: "16px",
                textAlign: "left",
                fontSize: "13px",
                display: "grid",
                gap: "10px",
                marginBottom: "24px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#6d7175" }}>Original item:</span>
                <span style={{ fontWeight: 600, color: "#202223" }}>{item?.originalTitle} ({item?.originalSize || "Standard"})</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#6d7175" }}>Replacement reserved:</span>
                <span style={{ fontWeight: 600, color: "#202223" }}>{selectedVariant?.size || item?.requestedSize || "Selected Variant"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#6d7175" }}>Status:</span>
                <span style={{ fontWeight: 600, color: "#008060" }}>{exchange.status}</span>
              </div>
            </div>

            <div style={{ fontSize: "13px", color: "#6d7175", textAlign: "left", background: "#f6f6f7", padding: "12px 16px", borderRadius: "6px" }}>
              <div style={{ fontWeight: 600, color: "#202223", marginBottom: "4px" }}>Return Instructions:</div>
              <div>{exchange.shop.returnShippingPolicy}</div>
            </div>
          </div>
        ) : (
          <Form method="post">
            <input type="hidden" name="requestedVariantId" value={selectedVariantId} />

            {/* Order Context Bar */}
            <div className="order-context-bar">
              <div>
                Order <span className="order-name">{exchange.shopifyOrderName || `#${exchange.shopifyOrderId}`}</span>
              </div>
              <div className="order-meta">
                Eligible until {formattedDeadline}
              </div>
            </div>

            {/* Product Summary Card */}
            <div className="product-summary-card">
              {item?.originalImageUrl ? (
                <img
                  src={item.originalImageUrl}
                  alt={item.originalTitle}
                  className="product-img"
                />
              ) : (
                <div className="product-img-fallback">🛍️</div>
              )}
              <div className="product-info">
                <h3>{item?.originalTitle}</h3>
                <p>
                  Current {optionNameLower}: <strong>{item?.originalSize || item?.originalVariantTitle || "Standard"}</strong> &bull; Qty: {item?.quantity || 1}
                </p>
              </div>
            </div>

            {actionData?.ok === false && actionData.error && (
              <div
                style={{
                  background: "#fdeded",
                  border: "1px solid #f9b8b8",
                  color: "#d72c0d",
                  borderRadius: "6px",
                  padding: "12px 14px",
                  fontSize: "13px",
                  marginBottom: "20px",
                }}
              >
                ⚠️ {actionData.error}
              </div>
            )}

            {/* Step 1: Reason */}
            <div className="step-section">
              <div className="step-label">01. Reason for Exchange</div>
              <h2 className="step-heading">Why are you exchanging this item?</h2>
              <div className="reasons-grid">
                {[
                  { id: "TOO_SMALL", label: `Too small (${optionNameLower})` },
                  { id: "TOO_LARGE", label: `Too large (${optionNameLower})` },
                  { id: "NEED_ANOTHER_SIZE", label: `Need another ${optionNameLower}` },
                  { id: "OTHER", label: "Other reason" },
                ].map((r) => {
                  const isSelected = selectedReason === r.id;
                  return (
                    <label
                      key={r.id}
                      className={`reason-option ${isSelected ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="reason"
                        value={r.id}
                        checked={isSelected}
                        onChange={() => setSelectedReason(r.id)}
                        style={{ accentColor: "#202223" }}
                      />
                      <span>{r.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Choose Replacement */}
            <div className="step-section">
              <div className="step-label">02. Choose Replacement</div>
              <h2 className="step-heading">Select your new {optionNameLower}</h2>
              {productVariants.length === 0 ? (
                <p style={{ fontSize: "13px", color: "#6d7175" }}>Loading available options...</p>
              ) : (
                <div className="variant-grid">
                  {productVariants.map((variant) => {
                    const isAvailable = variant.availableForSale && variant.totalInventory > 0;
                    const isSelected = selectedVariantId === variant.id;

                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`variant-btn ${isSelected ? "selected" : ""} ${!isAvailable ? "disabled" : ""}`}
                      >
                        <span className="variant-title">
                          {variant.size || variant.title}
                        </span>
                        <span
                          className={`variant-status ${isAvailable ? "available" : "out-of-stock"}`}
                        >
                          {isAvailable ? "Available" : "Out of stock"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Step 3: Review & Summary */}
            {selectedVariant ? (
              <div className="checkout-summary">
                <div className="step-label">03. Review Exchange</div>

                <div className="summary-row">
                  <span>Returning item:</span>
                  <span style={{ color: "#202223", fontWeight: 500 }}>
                    {item?.originalTitle} ({item?.originalSize || "Standard"})
                  </span>
                </div>

                <div className="summary-row">
                  <span>Replacing with:</span>
                  <span style={{ color: "#202223", fontWeight: 500 }}>
                    {item?.originalTitle} ({selectedVariant.size || selectedVariant.title})
                  </span>
                </div>

                <div className="summary-row total">
                  <span>Price difference:</span>
                  <span>
                    {priceDiff > 0.001
                      ? `+${formatMoney(priceDiff, currencyCode)}`
                      : priceDiff < -0.001
                        ? `-${formatMoney(Math.abs(priceDiff), currencyCode)}`
                        : `${formatMoney(0, currencyCode)}`}
                  </span>
                </div>

                {priceDiff > 0.001 ? (
                  <p style={{ fontSize: "12px", color: "#6d7175", margin: "-12px 0 16px 0" }}>
                    * Additional payment required upon confirmation.
                  </p>
                ) : priceDiff < -0.001 ? (
                  <p style={{ fontSize: "12px", color: "#6d7175", margin: "-12px 0 16px 0" }}>
                    * Refund difference will be returned to your original payment method.
                  </p>
                ) : (
                  <p style={{ fontSize: "12px", color: "#6d7175", margin: "-12px 0 16px 0" }}>
                    No additional payment required for this exchange.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!selectedVariantId}
                  className="primary-btn"
                >
                  Confirm Exchange Request
                </button>

                <p className="reassurance-note">
                  Your exchange request will be sent to {storeName} for processing.
                </p>
              </div>
            ) : null}
          </Form>
        )}
      </main>

      {/* Support & Minimal Footer */}
      <footer className="portal-footer">
        <p style={{ margin: "0 0 6px 0" }}>
          Need help with your exchange? Contact {storeName}.
        </p>
        <p style={{ margin: 0, fontSize: "11px", color: "#8c9196" }}>
          Powered by Swaply
        </p>
      </footer>
    </div>
  );
}

