import { db, Orders, Pasteles, inArray, like, and, lt, or } from "astro:db";
import type { APIContext } from "astro";
import type { Order, OrderProduct } from "db/config";

export const prerender = false;

const FILTER_EXPIRES_AT = Date.parse("2026-12-15T00:00:00-06:00");

function formatLocalDeliveryDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{1,2}):(\d{2})/.exec(value);
  if (!match) return value;
  const [, year, month, day, hour, minute] = match;
  return day + "/" + month + "/" + year + " " + hour.padStart(2, "0") + ":" + minute;
}

function formatCreatedDate(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-MX", {
    timeZone: "America/Monterrey",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function escapeCSV(value: string | number | null | undefined): string {
  if (value == null) return "";
  let text = String(value);
  if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
  if (text.includes(",") || text.includes('"') || text.includes("\n")) {
    return '"' + text.replace(/"/g, '""') + '"';
  }
  return text;
}

function parseProducts(value: unknown): OrderProduct[] {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? (parsed as OrderProduct[]) : [];
  } catch {
    return [];
  }
}

export async function GET({ locals }: APIContext) {
  if (!locals.user?.admin) {
    return new Response("No autorizado", { status: 401 });
  }
  if (Date.now() >= FILTER_EXPIRES_AT) {
    return new Response("Este filtro temporal ya expiró", { status: 410 });
  }

  const earlyPickupDates = or(
    ...Array.from({ length: 31 }, (_, index) => {
      const date = "2026-12-" + String(index + 1).padStart(2, "0");
      return and(
        like(Orders.fecha, date + "%"),
        lt(Orders.fecha, date + "T13:00"),
      );
    }),
  );

  const orders = await db
    .select()
    .from(Orders)
    .where(earlyPickupDates)
    .orderBy(Orders.fecha);

  const products = orders.flatMap((order) => parseProducts(order.productos));
  const uniqueProductIds = [...new Set(products.map((product) => product.id))];
  const cakes = uniqueProductIds.length
    ? await db
        .select({ id: Pasteles.id, nombre: Pasteles.nombre })
        .from(Pasteles)
        .where(inArray(Pasteles.id, uniqueProductIds))
    : [];
  const cakeNames = Object.fromEntries(cakes.map((cake) => [cake.id, cake.nombre]));

  const headers = [
    "ID",
    "Nombre",
    "Teléfono",
    "Email",
    "Productos",
    "Estado",
    "Sucursal",
    "Fecha de recolección",
    "Pedido creado",
  ];
  const rows = orders.map((order: Order) => {
    const productSummary = parseProducts(order.productos)
      .map((product) => (cakeNames[product.id] ?? product.id) + " ×" + product.cantidad + " (" + product.presentacion + ")")
      .join("; ");
    return [
      escapeCSV(order.id),
      escapeCSV(order.nombre),
      escapeCSV(order.tel),
      escapeCSV(order.email),
      escapeCSV(productSummary),
      escapeCSV(order.estado),
      escapeCSV(order.sucursal),
      escapeCSV(formatLocalDeliveryDate(order.fecha)),
      escapeCSV(formatCreatedDate(order.creado)),
    ];
  });

  const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\r\n");
  return new Response("\uFEFF" + csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=pedidos-recoleccion-antes-de-13-dic-2026.csv",
      "Cache-Control": "no-store",
    },
  });
}
