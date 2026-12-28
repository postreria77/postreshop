import { getSecret } from "astro:env/server";
import Stripe from "stripe";

const secretKey = getSecret("STRIPE_SECRET_KEY")!;
export const isStripeTest = secretKey?.startsWith("sk_test_") ?? false;
export const isPatch5Test = isStripeTest && process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "patch-5";
export const ALEMAN_TEST_PRICE = "price_1UVz6G2N0hejjjHD3eOKpbmb";
// Roscas de Reyes 2027 (mediana, $621) en modo de prueba, por id de producto en RMS (postrería)
export const ROSCA_TEST_PRICES: Record<string, string> = {
  "918": "price_1Urhif2N0hejjjHDoB2MN18r", // Pecan Cheesecake
  "919": "price_1Urhj32N0hejjjHDclYMO2ph", // Nutella Fresa
};
export const ALMOND_TOFFEE_TEST_PRICES = {
  tradicional: "price_1Qg4ku2N0hejjjHDeX1nriKg",
  anytime: "price_1QiMyG2N0hejjjHDlVycqmZ8",
} as const;

export const stripe = new Stripe(secretKey, {
  apiVersion: "2025-01-27.acacia",
});

import type { PresentacionesType } from "./pricesConfig";
import type { OrderProduct } from "db/config";
import type { CardBrandType } from "./systemOrders";

export type Product = {
  id: string;
  name: string;
  description: string | null;
  images: string[];
  default_price: string | Stripe.Price | null | undefined;
  active: boolean;
  metadata: Stripe.Metadata;
};

export type Discount = {
  coupon: string;
};

export const DISCOUNT_IDS: Record<PresentacionesType, string> = {
  tradicional: "asH52yZJ",
  anytime: "kI1H78wp",
  gift: "yBqsRBbc",
};

export async function getProducts() {
  try {
    const res = await stripe.products.list({
      expand: ["data.default_price"],
    });
    return res.data;
  } catch (error) {
    return [];
  }
}

export async function createStripeCheckout(
  connectedStripeAccount: string,
  order_id: number,
  line_items: Stripe.Checkout.SessionCreateParams.LineItem[],
  nombre: string,
  // discounts: Discount[],
): Promise<Stripe.Checkout.Session> {
  let payment_intent_data: Stripe.Checkout.SessionCreateParams.PaymentIntentData;
  if (isPatch5Test || connectedStripeAccount === "acct_1Qg3Dy2N0hejjjHD") {
    payment_intent_data = {
      metadata: {
        order_id: order_id,
        nombre_receptor: nombre,
        ...(isPatch5Test ? { test_source: "patch-5-test-order" } : {}),
      },
    };
  } else {
    payment_intent_data = {
      transfer_data: {
        destination: connectedStripeAccount,
      },
      metadata: {
        order_id: order_id,
        nombre_receptor: nombre,
        ...(isPatch5Test ? { test_source: "patch-5-test-order" } : {}),
      },
    };
  }
  return stripe.checkout.sessions.create({
    success_url: getSecret("STRIPE_SUCCESS_URL") + "/" + order_id,
    line_items,
    // discounts,
    mode: "payment",
    payment_intent_data: payment_intent_data,
    billing_address_collection: "required",
    expires_at: Math.floor(Date.now() / 1000) + 1800,
  });
}

export async function generateDiscountArray(
  products: OrderProduct[],
): Promise<Discount[]> {
  const discounts: Discount[] = [];
  for (const [key, value] of Object.entries(DISCOUNT_IDS)) {
    const pushValue = products.some(({ presentacion }) => presentacion === key);
    if (pushValue && value) {
      discounts.push({ coupon: value });
    }
  }
  return discounts;
}

/**
 * Used to get the card brand to send to the system along with order
 * @param paymentMethodId - The stripe payment method id
 * @returns CardBrandType | null
 */
export async function getCardBrand(
  paymentMethodId: string,
): Promise<{ brand: CardBrandType; titular: string } | null> {
  const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
  const cardBrand = paymentMethod.card?.brand;
  if (!cardBrand) {
    return null;
  }
  const titular = paymentMethod.billing_details?.name ?? "";
  return { brand: cardBrand as CardBrandType, titular };
}
