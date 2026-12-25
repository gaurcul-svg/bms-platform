// Abstraction over an external payment processor, so billing routes don't
// depend on a specific vendor. Swap MockPaymentProvider for a real one (e.g.
// Stripe) once credentials are available — same interface, no route changes.

export type PaymentIntent = {
  id: string;
  status: "requires_action" | "succeeded" | "failed";
  clientSecret: string;
};

export interface PaymentProvider {
  createPaymentIntent(amountCents: number, currency: string): Promise<PaymentIntent>;
}

export class MockPaymentProvider implements PaymentProvider {
  async createPaymentIntent(amountCents: number, currency: string): Promise<PaymentIntent> {
    return {
      id: `mock_pi_${Math.random().toString(36).slice(2)}`,
      status: "succeeded",
      clientSecret: `mock_secret_${amountCents}_${currency}`,
    };
  }
}

export const paymentProvider: PaymentProvider = new MockPaymentProvider();
