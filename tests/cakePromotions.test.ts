import { expect, it, vi } from "vitest";
import type Stripe from "stripe";
import type { OrderProduct } from "../db/config";
import { getCakePromotionPercent } from "../src/lib/cakePromotions";
import { preparePromotionCheckout } from "../src/lib/promotionCheckout";

const cakes = [
  {
    id: "1",
    precio: "price_cake",
    precioAnytime: "price_anytime",
    precioGift: "price_gift",
  },
];
const product: OrderProduct = {
  id: "1",
  id_pasteleria: "2",
  cantidad: 2,
  stripePriceId: "price_cake",
  precio: 1,
  categoria: "pasteles",
  presentacion: "tradicional",
};
const price = {
  active: true,
  currency: "mxn",
  unit_amount: 134000,
  type: "one_time",
  billing_scheme: "per_unit",
  product: "prod_cake",
} as Stripe.Price;

it.each([
  ["2026-11-30T05:59:59Z", 0],
  ["2026-11-30T06:00:00Z", 20],
  ["2026-12-01T05:59:59Z", 20],
  ["2026-12-01T06:00:00Z", 10],
  ["2027-01-01T05:59:59Z", 10],
  ["2027-01-01T06:00:00Z", 0],
])("uses Monterrey boundaries at %s", (date, percent) => {
  expect(getCakePromotionPercent(new Date(date))).toBe(percent);
});
it.each([
  ["2026-11-30", 107200, 20],
  ["2026-12-31", 120600, 10],
])(
  "charges Stripe's price with the promotion for %s",
  async (day, amount, percent) => {
    const result = await preparePromotionCheckout(
      [product],
      cakes,
      vi.fn().mockResolvedValue(price),
      new Date(`${day}T18:00:00Z`),
      "2027-01-05",
    );
    expect(result.lineItems).toEqual([
      {
        price_data: {
          currency: "mxn",
          product: "prod_cake",
          unit_amount: amount,
        },
        quantity: 2,
      },
    ]);
    expect(result.orderProducts[0]).toMatchObject({
      precio: amount / 100,
      promotionPercent: percent,
      stripePriceId: "price_cake",
    });
  },
);
it.each([
  ["anytime", "price_anytime"],
  ["gift", "price_gift"],
] as const)("includes %s cakes", async (size, id) => {
  const result = await preparePromotionCheckout(
    [{ ...product, presentacion: size, stripePriceId: id }],
    cakes,
    vi.fn().mockResolvedValue(price),
    new Date("2026-11-30T18:00:00Z"),
    "2026-12-05",
  );
  expect(result.orderProducts[0].promotionPercent).toBe(20);
});
it("does not discount other categories in mixed carts", async () => {
  const rosca = {
    ...product,
    categoria: "roscas",
    stripePriceId: "price_rosca",
  } as OrderProduct;
  const result = await preparePromotionCheckout(
    [product, rosca],
    cakes,
    vi.fn().mockResolvedValue(price),
    new Date("2026-12-01T18:00:00Z"),
    "2026-12-24",
  );
  expect(result.lineItems[1]).toEqual({ price: "price_rosca", quantity: 2 });
  expect(result.orderProducts[1].promotionPercent).toBeUndefined();
});
it("rejects substituted prices, fractional quantities, and inactive prices", async () => {
  const now = new Date("2026-11-30T18:00:00Z");
  await expect(
    preparePromotionCheckout(
      [{ ...product, stripePriceId: "other" }],
      cakes,
      vi.fn(),
      now,
      "2026-12-05",
    ),
  ).rejects.toThrow();
  await expect(
    preparePromotionCheckout(
      [{ ...product, cantidad: 1.5 }],
      cakes,
      vi.fn(),
      now,
      "2026-12-05",
    ),
  ).rejects.toThrow();
  await expect(
    preparePromotionCheckout(
      [product],
      cakes,
      vi.fn().mockResolvedValue({ ...price, active: false }),
      now,
      "2026-12-05",
    ),
  ).rejects.toThrow();
});
it("discards client-supplied promotions outside the campaign", async () => {
  const retrieve = vi.fn();
  const result = await preparePromotionCheckout(
    [{ ...product, promotionPercent: 20 }],
    [],
    retrieve,
    new Date("2027-01-01T18:00:00Z"),
    "2027-01-02",
  );
  expect(result.orderProducts[0].promotionPercent).toBeUndefined();
  expect(result.lineItems[0]).toEqual({ price: "price_cake", quantity: 2 });
  expect(retrieve).not.toHaveBeenCalled();
});
