import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";

export async function getOrderForExchange(
  admin: AdminApiContext,
  orderId: string,
) {
  const response = await admin.graphql(
    `#graphql
      query SwaplyOrderForExchange($id: ID!) {
        order(id: $id) {
          id
          name
          createdAt
          displayFulfillmentStatus
          customer {
            id
            email
            firstName
            lastName
          }
          lineItems(first: 50) {
            nodes {
              id
              title
              quantity
              refundableQuantity
              image {
                url
                altText
              }
              product {
                id
                title
              }
              variant {
                id
                title
                sku
                selectedOptions {
                  name
                  value
                }
                inventoryItem {
                  id
                }
              }
            }
          }
        }
      }`,
    { variables: { id: orderId } },
  );

  return response.json();
}

