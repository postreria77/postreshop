import type Stripe from "stripe";
import type { OrderProduct } from "db/config";
import {
  getCakePromotionPercent,
  getPromotionalAmount,
} from "./cakePromotions";

type CakePrices = {
  id: string;
  precio: string;
  precioAnytime: string | null;
  precioGift: string | null;
};

export async function preparePromotionCheckout(
  products: OrderProduct[],
  cakes: CakePrices[],
  retrievePrice: (id: string) => Promise<Stripe.Price>,
  now: Date,
  deliveryDate: string,
) {
  const percent = getCakePromotionPercent(now);
  const orderProducts: OrderProduct[] = [];
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

  for (const product of products) {
    // Promotion information is set only by the server, including for saved carts.
    const { promotionPercent: _untrustedPercent, ...orderProduct } = product;
    if (!product.stripePriceId) {
      orderProducts.push(orderProduct);
      continue;
    }

    if (percent && product.categoria === "pasteles") {
      const cake = cakes.find((cake) => cake.id === product.id);
      const prices = {
        tradicional: cake?.precio,
        anytime: cake?.precioAnytime,
        gift: cake?.precioGift,
      };
      if (
        prices[product.presentacion as keyof typeof prices] !==
          product.stripePriceId ||
        !Number.isSafeInteger(product.cantidad) ||
        product.cantidad < 1
      ) {
        throw new Error(
          "El pastel o la presentación cambió. Actualiza tu carrito.",
        );
      }
      const price = await retrievePrice(product.stripePriceId);
      if (
        !price.active ||
        price.currency !== "mxn" ||
        price.type !== "one_time" ||
        price.unit_amount === null ||
        price.unit_amount <= 0 ||
        price.billing_scheme !== "per_unit"
      ) {
        throw new Error(
          "El precio del pastel no está disponible. Actualiza tu carrito.",
        );
      }
      const amount = getPromotionalAmount(price.unit_amount, percent);
      lineItems.push({
        price_data: {
          currency: price.currency,
          product:
            typeof price.product === "string"
              ? price.product
              : price.product.id,
          unit_amount: amount,
        },
        quantity: product.cantidad,
      });
      orderProducts.push({
        ...orderProduct,
        precio: amount / 100,
        promotionPercent: percent,
      });
    } else {
      lineItems.push({
        price:
          deliveryDate.slice(0, 10) === "2026-08-28" &&
          product.discountedStripePriceId
            ? product.discountedStripePriceId
            : product.stripePriceId,
        quantity: product.cantidad,
      });
      orderProducts.push(orderProduct);
    }
  }

  return { orderProducts, lineItems };
}
