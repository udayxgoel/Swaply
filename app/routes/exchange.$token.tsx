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

  if (item?.originalProductId) {
    const productData = await getProductVariantsForExchange(
      exchange.shop.shopDomain,
      item.originalProductId,
    );
    if (productData) {
      productVariants = productData.variants;
    }
  }

  return { exchange, item, productVariants };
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
    return { ok: false, error: "Please select your desired replacement size." };
  }

  const result = await submitCustomerExchange({
    token,
    reason,
    reasonNote,
    requestedVariantId,
  });

  return result;
};

export default function CustomerExchange() {
  const { exchange, item, productVariants } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ ok: boolean; error?: string }>();

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    item?.requestedVariantId || "",
  );
  const [selectedReason, setSelectedReason] = useState<string>("NEED_ANOTHER_SIZE");

  const selectedVariant = productVariants.find((v) => v.id === selectedVariantId);
  const isCompleted = exchange.status !== "REQUESTED" || actionData?.ok;

  return (
    <div style={containerStyle}>
      <header style={headerStyle}>
        <div style={logoStyle}>{exchange.shop.name || "Swaply Returns"}</div>
        <div style={badgeStyle}>Fast Size Exchange</div>
      </header>

      <main style={cardStyle}>
        {isCompleted ? (
          <section style={successBoxStyle}>
            <div style={successIconStyle}>✓</div>
            <h1 style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>
              Exchange Request Confirmed!
            </h1>
            <p style={{ color: "#475569", marginBottom: "1.5rem" }}>
              Your size reservation for <strong>{item?.originalTitle}</strong> has been secured.
            </p>
            <div style={infoGridStyle}>
              <div style={infoItemStyle}>
                <span style={infoLabelStyle}>Original Size</span>
                <span style={infoValueStyle}>{item?.originalSize || "Standard"}</span>
              </div>
              <div style={infoItemStyle}>
                <span style={infoLabelStyle}>New Reserved Size</span>
                <span style={infoValueStyle}>
                  {selectedVariant?.size || item?.requestedSize || "Selected Size"}
                </span>
              </div>
              <div style={infoItemStyle}>
                <span style={infoLabelStyle}>Status</span>
                <span style={infoValueStyle}>{exchange.status}</span>
              </div>
            </div>
            <p style={{ fontSize: "0.875rem", color: "#64748b", marginTop: "1.5rem" }}>
              {exchange.shop.returnShippingPolicy}
            </p>
          </section>
        ) : (
          <>
            <section style={{ marginBottom: "1.5rem" }}>
              <span style={{ fontSize: "0.875rem", color: "#64748b", fontWeight: 600 }}>
                ORDER {exchange.shopifyOrderName || `#${exchange.shopifyOrderId}`}
              </span>
              <h1 style={{ fontSize: "1.6rem", marginTop: "0.25rem", color: "#0f172a" }}>
                Select Replacement Size
              </h1>
            </section>

            {/* Product Item Preview */}
            <div style={productCardStyle}>
              {item?.originalImageUrl ? (
                <img
                  src={item.originalImageUrl}
                  alt={item.originalTitle}
                  style={productImgStyle}
                />
              ) : null}
              <div>
                <h3 style={{ margin: "0 0 0.25rem 0", fontSize: "1.1rem" }}>
                  {item?.originalTitle}
                </h3>
                <p style={{ margin: 0, color: "#64748b", fontSize: "0.9rem" }}>
                  Current Size: <strong>{item?.originalSize || item?.originalVariantTitle}</strong>
                </p>
              </div>
            </div>

            {actionData?.ok === false && actionData.error && (
              <div style={errorAlertStyle}>⚠️ {actionData.error}</div>
            )}

            <Form method="post">
              <input type="hidden" name="requestedVariantId" value={selectedVariantId} />

              {/* Step 1: Exchange Reason */}
              <section style={{ marginBottom: "1.5rem" }}>
                <h2 style={sectionTitleStyle}>1. Why are you exchanging?</h2>
                <div style={radioGroupStyle}>
                  {[
                    { id: "TOO_SMALL", label: "Too small" },
                    { id: "TOO_LARGE", label: "Too large" },
                    { id: "NEED_ANOTHER_SIZE", label: "Need another size" },
                    { id: "OTHER", label: "Other reason" },
                  ].map((r) => (
                    <label
                      key={r.id}
                      style={{
                        ...radioLabelStyle,
                        borderColor: selectedReason === r.id ? "#2563eb" : "#e2e8f0",
                        backgroundColor: selectedReason === r.id ? "#eff6ff" : "#ffffff",
                      }}
                    >
                      <input
                        type="radio"
                        name="reason"
                        value={r.id}
                        checked={selectedReason === r.id}
                        onChange={() => setSelectedReason(r.id)}
                        style={{ marginRight: "0.5rem" }}
                      />
                      {r.label}
                    </label>
                  ))}
                </div>
              </section>

              {/* Step 2: Choose New Size */}
              <section style={{ marginBottom: "2rem" }}>
                <h2 style={sectionTitleStyle}>2. Choose your new size</h2>
                {productVariants.length === 0 ? (
                  <p style={{ color: "#64748b" }}>Loading available size options...</p>
                ) : (
                  <div style={sizeGridStyle}>
                    {productVariants.map((variant) => {
                      const isAvailable = variant.availableForSale && variant.totalInventory > 0;
                      const isSelected = selectedVariantId === variant.id;

                      return (
                        <button
                          key={variant.id}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => setSelectedVariantId(variant.id)}
                          style={{
                            ...sizeBtnStyle,
                            opacity: isAvailable ? 1 : 0.4,
                            cursor: isAvailable ? "pointer" : "not-allowed",
                            borderColor: isSelected ? "#2563eb" : "#cbd5e1",
                            backgroundColor: isSelected ? "#2563eb" : "#ffffff",
                            color: isSelected ? "#ffffff" : "#1e293b",
                          }}
                        >
                          <span style={{ fontWeight: 700 }}>
                            {variant.size || variant.title}
                          </span>
                          <span
                            style={{
                              fontSize: "0.75rem",
                              marginTop: "2px",
                              color: isSelected ? "#e0e7ff" : isAvailable ? "#16a34a" : "#dc2626",
                            }}
                          >
                            {isAvailable ? "Available" : "Out of stock"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Summary & Confirmation */}
              {selectedVariant ? (
                <section style={summaryBoxStyle}>
                  <div style={{ fontSize: "0.9rem", color: "#334155", marginBottom: "0.75rem" }}>
                    <strong>Exchange Summary:</strong> {item?.originalTitle} (
                    {item?.originalSize || "Current"}) → <strong>{selectedVariant.size}</strong>
                  </div>
                  <button
                    type="submit"
                    disabled={!selectedVariantId}
                    style={{
                      ...primaryBtnStyle,
                      opacity: selectedVariantId ? 1 : 0.6,
                    }}
                  >
                    Confirm & Reserve Size
                  </button>
                </section>
              ) : null}
            </Form>
          </>
        )}
      </main>
    </div>
  );
}

// Inline Styles for Customer Portal
const containerStyle: React.CSSProperties = {
  minHeight: "100vh",
  backgroundColor: "#f8fafc",
  fontFamily:
    "'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  padding: "1.5rem 1rem",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
};

const headerStyle: React.CSSProperties = {
  width: "100%",
  maxWidth: "560px",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "1.25rem",
};

const logoStyle: React.CSSProperties = {
  fontWeight: 800,
  fontSize: "1.25rem",
  color: "#0f172a",
};

const badgeStyle: React.CSSProperties = {
  backgroundColor: "#dbeafe",
  color: "#1e40af",
  fontSize: "0.75rem",
  fontWeight: 700,
  padding: "0.25rem 0.6rem",
  borderRadius: "9999px",
};

const cardStyle: React.CSSProperties = {
  width: "100%",
  maxWidth: "560px",
  backgroundColor: "#ffffff",
  borderRadius: "16px",
  boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)",
  border: "1px solid #e2e8f0",
  padding: "2rem",
};

const productCardStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "1rem",
  backgroundColor: "#f1f5f9",
  padding: "1rem",
  borderRadius: "12px",
  marginBottom: "1.5rem",
};

const productImgStyle: React.CSSProperties = {
  width: "60px",
  height: "60px",
  objectFit: "cover",
  borderRadius: "8px",
};

const sectionTitleStyle: React.CSSProperties = {
  fontSize: "1rem",
  fontWeight: 700,
  color: "#1e293b",
  marginBottom: "0.75rem",
};

const radioGroupStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: "0.75rem",
};

const radioLabelStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  padding: "0.75rem",
  borderRadius: "10px",
  border: "1.5px solid #e2e8f0",
  fontSize: "0.875rem",
  fontWeight: 600,
  cursor: "pointer",
  transition: "all 0.15s ease",
};

const sizeGridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))",
  gap: "0.75rem",
};

const sizeBtnStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  padding: "0.75rem 0.5rem",
  borderRadius: "12px",
  border: "2px solid #cbd5e1",
  fontSize: "0.9rem",
  transition: "all 0.15s ease",
};

const summaryBoxStyle: React.CSSProperties = {
  backgroundColor: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
  padding: "1.25rem",
  marginTop: "1.5rem",
};

const primaryBtnStyle: React.CSSProperties = {
  width: "100%",
  backgroundColor: "#2563eb",
  color: "#ffffff",
  border: "none",
  borderRadius: "10px",
  padding: "0.875rem",
  fontSize: "1rem",
  fontWeight: 700,
  cursor: "pointer",
  boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
};

const errorAlertStyle: React.CSSProperties = {
  backgroundColor: "#fef2f2",
  color: "#991b1b",
  border: "1px solid #fecaca",
  borderRadius: "10px",
  padding: "0.75rem 1rem",
  fontSize: "0.875rem",
  marginBottom: "1.25rem",
};

const successBoxStyle: React.CSSProperties = {
  textAlign: "center",
  padding: "1rem 0",
};

const successIconStyle: React.CSSProperties = {
  width: "56px",
  height: "56px",
  backgroundColor: "#dcfce7",
  color: "#166534",
  fontSize: "1.75rem",
  fontWeight: 800,
  borderRadius: "50%",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  margin: "0 auto 1rem auto",
};

const infoGridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr 1fr",
  gap: "0.5rem",
  backgroundColor: "#f8fafc",
  padding: "1rem",
  borderRadius: "10px",
  textAlign: "left",
};

const infoItemStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
};

const infoLabelStyle: React.CSSProperties = {
  fontSize: "0.75rem",
  color: "#64748b",
  fontWeight: 600,
};

const infoValueStyle: React.CSSProperties = {
  fontSize: "0.875rem",
  color: "#0f172a",
  fontWeight: 700,
  marginTop: "0.15rem",
};
