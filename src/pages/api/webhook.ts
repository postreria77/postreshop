export const prerender = false;

import type { APIRoute } from "astro";
import { getCardBrand, stripe } from "../../lib/stripe";
import { db, eq, inArray, Pasteles, ProcessedEvents } from "astro:db";
import { getSecret } from "astro:env/server";
import type {
  OrderProduct,
  SpecialOrderDate,
  SystemOrder,
  SystemOrderProduct,
  PastelIdsEspeciales,
} from "db/config";
import { isStripeTest, isPatch5Test } from "@/lib/stripe";
import { getPresentacionIds } from "@/lib/pricesConfig";
import {
  handleProcessError,
  sendEmailReceipt,
  sendRmsFailureAlert,
  updateOrder,
  uploadOrderToSystem,
} from "@/lib/systemOrders";

type Brands = "postreria" | "pasteleria";

export function checkBrand(sucursalId: string): Brands {
  switch (sucursalId) {
    case "520":
    case "536":
      return "pasteleria";
    default:
      return "postreria";
  }
}

/**
 * Generate the system product array from the products in the order.
 * @param sucursal - The ID of the branch where the order was placed.
 * @param productos - The array of products in the order.
 * @returns The array of products ready to be sent to the system.
 */
export async function getSentProducts(
  sucursal: string,
  productos: OrderProduct[],
): Promise<SystemOrderProduct[]> {
  const brand = checkBrand(sucursal);

  const fetchPrice = async (stripePriceId: string, fallback: number): Promise<number> => {
    try {
      const price = await stripe.prices.retrieve(stripePriceId);
      return (price.unit_amount ?? 0) / 100;
    } catch {
      return fallback;
    }
  };

  return await Promise.all(
    productos.map(async (producto) => {
      const presentacion = getPresentacionIds(
        producto.categoria,
        producto.presentacion,
      );
      const precio = await fetchPrice(producto.stripePriceId, producto.precio);

      if (brand === "pasteleria") {
        return {
          producto: producto.id_pasteleria,
          cantidad: producto.cantidad,
          presentacion: presentacion.pasteleria,
          precioProducto: 0,
          precioPresentacion: precio,
          comentarios: "",
        };
      } else {
        return {
          producto: producto.id,
          cantidad: producto.cantidad,
          presentacion: presentacion.postreria,
          precioProducto: 0,
          precioPresentacion: precio,
          comentarios: "",
        };
      }
    }),
  );
}

export async function getSpecialIdProducts(
  systemProducts: SystemOrderProduct[],
  productos: OrderProduct[],
  brand: Brands,
  type: SpecialOrderDate["type"],
): Promise<SystemOrderProduct[]> {
  const pasteles = await db
    .select()
    .from(Pasteles)
    .where(
      inArray(
        Pasteles.id,
        productos.map((p) => p.id),
      ),
    );

  return systemProducts.map((product) => {
    const productIdEspecial = pasteles.find((p) =>
      brand === "pasteleria"
        ? p.id_pasteleria === product.producto
        : p.id === product.producto,
    )?.id_especiales as PastelIdsEspeciales;
    const idEspecial = productIdEspecial[brand][type];
    return {
      ...product,
      producto: idEspecial ?? product.producto,
    };
  });
}

const endpointSecret = getSecret("STRIPE_WEBHOOK_SECRET");

if (!endpointSecret) {
  throw new Error("STRIPE_WEBHOOK_SECRET is not defined");
}

export const POST: APIRoute = async ({ request, callAction }) => {
  // Get the body and signature for the request
  const requestBody = await request.text();
  const sig = request.headers.get("stripe-signature");
  if (sig === null) {
    return handleProcessError("Couldn't verify webhook signature", 400);
  }

  // Make the stripe event and handle errors
  let event;
  try {
    event = stripe.webhooks.constructEvent(requestBody, sig, endpointSecret);
  } catch (err) {
    return handleProcessError(`Webhook Error: ${err}`, 400);
  }

  if (event.livemode === isStripeTest || (!event.livemode && !isPatch5Test)) {
    return new Response("Payment environment mismatch", { status: 400 });
  }

  // Idempotency check: skip if this event was already processed
  const existingEvent = await db
    .select()
    .from(ProcessedEvents)
    .where(eq(ProcessedEvents.id, event.id));

  if (existingEvent.length > 0) {
    console.log(`Duplicate webhook event ignored: ${event.id}`);
    return new Response(`Duplicate event ignored: ${event.id}`, {
      status: 200,
    });
  }

  // Handle the event per type and return on the default
  switch (event.type) {
    case "payment_intent.succeeded":
      const paymentIntent = event.data.object;
      if (!event.livemode && !["patch-5-aleman", "patch-5-test-order"].includes(paymentIntent.metadata.test_source ?? "")) {
        return new Response("Unrelated test event ignored", { status: 200 });
      }

      // Handle missing orderId on stripe event
      const orderId = paymentIntent.metadata.order_id;
      if (!orderId) {
        console.log("Order ID not found in payment intent metadata");
        return handleProcessError(
          "Order ID not found in payment intent metadata",
          400,
        );
      }

      const numberOrderId = parseInt(orderId);
      if (isNaN(numberOrderId)) {
        return handleProcessError("Order ID is not a number", 400);
      }

      // Handle missing paymentMethodId on stripe event
      const paymentMethodId = paymentIntent.payment_method;
      if (!paymentMethodId) {
        console.log("Payment method ID not found in payment intent");
        return handleProcessError(
          "Payment method ID not found in payment intent",
          400,
        );
      }

      // Handle missing cardBrand on stripe event
      const cardDetails = await getCardBrand(paymentMethodId.toString());
      if (!cardDetails) {
        return handleProcessError(
          "Card brand not found in payment method",
          400,
        );
      }
      const { brand: cardBrand, titular: titularFromCard } = cardDetails;

      // Use billing name from card, fallback to nombre_receptor from metadata
      const titular = titularFromCard || paymentIntent.metadata.nombre_receptor || "";

      // Update incoming order by ID
      console.log("Updating order with ID:", numberOrderId);
      let { data, error, email } = await updateOrder(numberOrderId, cardBrand, titular);

      if (error) {
        console.error(error.message);
        return new Response("Error updating order", { status: 500 });
      } else if (data) {
        if (!event.livemode) {
          const isCakeTestOrder = data.sucursalId === "43" && data.productos.length === 1 && ["81", "1142", "1128"].includes(data.productos[0].producto) && ["68", "1069"].includes(data.productos[0].presentacion) && data.nombre === "prueba — no preparar";
          // Roscas medianas de prueba (cualquier sucursal): Postrería 918/919 pres. 29, Pastelería 247/248 pres. 400
          const isRoscaTestOrder = data.productos.length === 1 && ["918", "919", "247", "248"].includes(data.productos[0].producto) && ["29", "400"].includes(data.productos[0].presentacion) && data.nombre === "prueba — no preparar";
          if (!isCakeTestOrder && !isRoscaTestOrder) {
            return new Response("Invalid test order", { status: 400 });
          }
          data.productos[0].comentarios = "PRUEBA — NO PREPARAR";
          data.referencia = "PRUEBA — NO PREPARAR";
        }
        console.log("Uploading order to system...");
        const { data: orderData, error: orderError } =
          await uploadOrderToSystem(data, numberOrderId);
        if (orderError) {
          // Retorna 500 para que Stripe reintente el webhook automáticamente
          console.error("RMS error:", orderError.message);
          if (event.livemode) await sendRmsFailureAlert(numberOrderId, data.nombre, orderError.message);
          return new Response("Error uploading to RMS", { status: 500 });
        } else if (orderData) {
          if (!email) {
            return new Response("No email provided", { status: 500 });
          }
          if (event.livemode) await sendEmailReceipt(numberOrderId, email, callAction);
          await db.insert(ProcessedEvents).values({
            id: event.id,
            processedAt: new Date().toISOString(),
          });
          break;
        }
      }

    default:
      handleProcessError(`Unhandled event type ${event.type}`, 400);
      break;
  }

  return new Response(`Webhook received: ${event.type}`, {
    status: 200,
  });
};
