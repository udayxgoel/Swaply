import { unauthenticated } from "../../shopify.server";

export type ProductVariantOption = {
  id: string;
  title: string;
  sku: string | null;
  price: string;
  availableForSale: boolean;
  totalInventory: number;
  inventoryItemId: string | null;
  size: string | null;
};

export type ProductWithOptions = {
  id: string;
  title: string;
  options: { name: string; values: string[] }[];
  variants: ProductVariantOption[];
};

export async function getProductVariantsForExchange(
  shopDomain: string,
  productId: string,
): Promise<ProductWithOptions | null> {
  const { admin } = await unauthenticated.admin(shopDomain);

  const response = await admin.graphql(
    `#graphql
      query SwaplyProductVariants($id: ID!) {
        product(id: $id) {
          id
          title
          options {
            name
            values
          }
          variants(first: 100) {
            nodes {
              id
              title
              sku
              price
              availableForSale
              inventoryQuantity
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
      }`,
    { variables: { id: productId } },
  );

  const json = await response.json();
  const product = json?.data?.product;

  if (!product) {
    return null;
  }

  const variants: ProductVariantOption[] = (product.variants?.nodes || []).map(
    (node: {
      id: string;
      title: string;
      sku?: string;
      price?: string;
      availableForSale?: boolean;
      inventoryQuantity?: number;
      selectedOptions?: { name: string; value: string }[];
      inventoryItem?: { id: string };
    }) => {
      const sizeOption = node.selectedOptions?.find(
        (opt) => opt.name.toLowerCase() === "size",
      );

      return {
        id: node.id,
        title: node.title,
        sku: node.sku || null,
        price: node.price || "0.00",
        availableForSale: Boolean(node.availableForSale),
        totalInventory: node.inventoryQuantity ?? 0,
        inventoryItemId: node.inventoryItem?.id || null,
        size: sizeOption?.value || node.title,
      };
    },
  );

  return {
    id: product.id,
    title: product.title,
    options: product.options || [],
    variants,
  };
}
