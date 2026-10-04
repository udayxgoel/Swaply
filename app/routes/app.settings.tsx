import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, redirect, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import db from "../db.server";
import { ensureShop } from "../models/shop.server";
import { authenticate } from "../shopify.server";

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
    <s-page heading="Settings">
      <s-section heading="Exchange policy">
        <Form method="post">
          <s-stack direction="block" gap="base">
            <label>
              Exchange window
              <input
                name="exchangeWindowDays"
                type="number"
                defaultValue={shop.exchangeWindowDays}
                min={1}
                max={120}
              />
            </label>
            <label>
              Inventory reservation
              <input
                name="reservationTtlHours"
                type="number"
                defaultValue={shop.reservationTtlHours}
                min={1}
                max={168}
              />
            </label>
            <label>
              Eligible products
              <input
                name="eligibleProductQuery"
                defaultValue={settings.eligibleProductQuery ?? ""}
                placeholder="tag:exchange-eligible"
              />
            </label>
            <label>
              Return shipping policy
              <textarea
                name="returnShippingPolicy"
                defaultValue={shop.returnShippingPolicy}
                rows={3}
              />
            </label>
            <label>
              Customer message
              <textarea
                name="customerMessage"
                defaultValue={settings.customerMessage ?? ""}
                rows={3}
              />
            </label>
            <s-button type="submit">Save settings</s-button>
          </s-stack>
        </Form>
      </s-section>
    </s-page>
  );
}

function clampNumber(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(Math.max(Math.round(value), min), max);
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

