export type CreateReturnShipmentInput = {
  exchangeId: string;
  shopDomain: string;
  orderId: string;
};

export type ReturnShipmentResult = {
  provider: string;
  providerShipmentId: string;
  labelUrl?: string;
  trackingNumber?: string;
  trackingUrl?: string;
};

export interface ShippingProvider {
  createReturnShipment(
    input: CreateReturnShipmentInput,
  ): Promise<ReturnShipmentResult>;
}

export class ManualShippingProvider implements ShippingProvider {
  async createReturnShipment(
    input: CreateReturnShipmentInput,
  ): Promise<ReturnShipmentResult> {
    void input;

    throw new Error(
      "No return shipping provider is configured. Set SHIPPING_PROVIDER before enabling automatic labels.",
    );
  }
}

