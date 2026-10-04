import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, redirect, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import db from "../db.server";
import { ensureShop } from "../models/shop.server";
import { authenticate } from "../shopify.server";
import { DashboardHeader } from "../components/dashboard/Header";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session.shop);
  const settings = await db.exchangeSetting.upsert({
    where: { shopId: shop.id },
    create: { shopId: shop.id },
    update: {},
  });

  return { shop, settings };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session.shop);
  const formData = await request.formData();
  const exchangeWindowDays = Number(formData.get("exchangeWindowDays"));
  const reservationTtlHours = Number(formData.get("reservationTtlHours"));

  await db.shop.update({
    where: { id: shop.id },
    data: {
      exchangeWindowDays: clampNumber(exchangeWindowDays, 1, 120),
      reservationTtlHours: clampNumber(reservationTtlHours, 1, 168),
      returnShippingPolicy:
        String(formData.get("returnShippingPolicy") ?? "").trim() ||
        shop.returnShippingPolicy,
    },
  });

  await db.exchangeSetting.upsert({
    where: { shopId: shop.id },
    create: {
      shopId: shop.id,
      customerMessage: String(formData.get("customerMessage") ?? "").trim(),
      eligibleProductQuery: String(
        formData.get("eligibleProductQuery") ?? "",
      ).trim(),
    },
    update: {
      customerMessage: String(formData.get("customerMessage") ?? "").trim(),
      eligibleProductQuery: String(
        formData.get("eligibleProductQuery") ?? "",
      ).trim(),
    },
  });

  return redirect("/app/settings");
};

export default function Settings() {
  const { shop, settings } = useLoaderData<typeof loader>();

  return (
    <s-page heading="">
      <DashboardHeader
        title="Settings"
        subtitle="Configure exchange eligibility windows, inventory reservation TTL, and return policies."
      />

      <s-section>
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            padding: "2rem",
            maxWidth: "680px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
          }}
        >
          <Form method="post">
            <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              {/* Exchange Window */}
              <div>
                <label
                  htmlFor="exchangeWindowDays"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "#0f172a",
                    marginBottom: "0.375rem",
                  }}
                >
                  Exchange Window (Days)
                </label>
                <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "0.5rem" }}>
                  Number of days after order fulfillment that customers are eligible to request a size exchange.
                </div>
                <input
                  id="exchangeWindowDays"
                  name="exchangeWindowDays"
                  type="number"
                  defaultValue={shop.exchangeWindowDays}
                  min={1}
                  max={120}
                  style={inputStyle}
                />
              </div>

              {/* Reservation TTL */}
              <div>
                <label
                  htmlFor="reservationTtlHours"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "#0f172a",
                    marginBottom: "0.375rem",
                  }}
                >
                  Inventory Lock Duration (Hours)
                </label>
                <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "0.5rem" }}>
                  Duration to reserve requested sizes in stock while awaiting the customer&#39;s return parcel.
                </div>
                <input
                  id="reservationTtlHours"
                  name="reservationTtlHours"
                  type="number"
                  defaultValue={shop.reservationTtlHours}
                  min={1}
                  max={168}
                  style={inputStyle}
                />
              </div>

              {/* Eligible Product Tag */}
              <div>
                <label
                  htmlFor="eligibleProductQuery"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "#0f172a",
                    marginBottom: "0.375rem",
                  }}
                >
                  Eligible Product Filter
                </label>
                <input
                  id="eligibleProductQuery"
                  name="eligibleProductQuery"
                  defaultValue={settings.eligibleProductQuery ?? ""}
                  placeholder="e.g. tag:exchange-eligible"
                  style={inputStyle}
                />
              </div>

              {/* Return Shipping Policy */}
              <div>
                <label
                  htmlFor="returnShippingPolicy"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "#0f172a",
                    marginBottom: "0.375rem",
                  }}
                >
                  Return Shipping Instructions
                </label>
                <textarea
                  id="returnShippingPolicy"
                  name="returnShippingPolicy"
                  defaultValue={shop.returnShippingPolicy}
                  rows={3}
                  style={textareaStyle}
                />
              </div>

              {/* Customer Message */}
              <div>
                <label
                  htmlFor="customerMessage"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "#0f172a",
                    marginBottom: "0.375rem",
                  }}
                >
                  Customer Banner Message
                </label>
                <textarea
                  id="customerMessage"
                  name="customerMessage"
                  defaultValue={settings.customerMessage ?? ""}
                  rows={3}
                  placeholder="Message displayed to customers on the exchange portal..."
                  style={textareaStyle}
                />
              </div>

              <div style={{ marginTop: "0.5rem" }}>
                <button type="submit" style={submitBtnStyle}>
                  Save Policy Settings
                </button>
              </div>
            </div>
          </Form>
        </div>
      </s-section>
    </s-page>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.625rem 0.875rem",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  fontSize: "0.875rem",
  fontFamily: "'Poppins', sans-serif",
  boxSizing: "border-box",
};

const textareaStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.625rem 0.875rem",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  fontSize: "0.875rem",
  fontFamily: "'Poppins', sans-serif",
  boxSizing: "border-box",
  resize: "vertical",
};

const submitBtnStyle: React.CSSProperties = {
  backgroundColor: "#2563eb",
  color: "#ffffff",
  border: "none",
  borderRadius: "8px",
  padding: "0.75rem 1.5rem",
  fontSize: "0.875rem",
  fontWeight: 600,
  cursor: "pointer",
  boxShadow: "0 2px 6px rgba(37,99,235,0.2)",
};

function clampNumber(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(Math.max(Math.round(value), min), max);
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
