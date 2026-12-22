import { db, Orders, Pasteles, like, eq, or, and, inArray, desc } from "astro:db";
import type { APIContext } from "astro";
import type { Order, OrderProduct } from "db/config";

export const prerender = false;

function formatCSVDate(dateString: string): string {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;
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
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function GET({ request, locals }: APIContext) {
  if (!locals.user?.admin) {
    return new Response("No autorizado", { status: 401 });
  }

  const url = new URL(request.url);
  const buscar = url.searchParams.get("buscar")?.trim() || "";
  const fechaEntrega = url.searchParams.get("fechaEntrega")?.trim() || "";
  const fechaPedido = url.searchParams.get("fechaPedido")?.trim() || "";
  const estado = url.searchParams.get("estado")?.trim() || "";

  if (!fechaEntrega && !fechaPedido) {
    return new Response("Selecciona una fecha para descargar pedidos", { status: 400 });
  }
  if ((fechaEntrega && !isISODate(fechaEntrega)) || (fechaPedido && !isISODate(fechaPedido))) {
    return new Response("Fecha inválida", { status: 400 });
  }

  const isId = buscar && /^\d+$/.test(buscar);
  const searchFilter = buscar
    ? isId
      ? eq(Orders.id, parseInt(buscar, 10))
      : or(like(Orders.nombre, `%${buscar}%`), like(Orders.email, `%${buscar}%`))
    : undefined;
  const fechaEntregaFilter = fechaEntrega ? like(Orders.fecha, `${fechaEntrega}%`) : undefined;
  const fechaPedidoFilter = fechaPedido ? like(Orders.creado, `${fechaPedido}%`) : undefined;
  const estadoFilter = estado === "Errores"
    ? like(Orders.estado, "Error%")
    : estado
      ? eq(Orders.estado, estado)
      : undefined;
  const filters = [searchFilter, fechaEntregaFilter, fechaPedidoFilter, estadoFilter].filter(Boolean);
  const whereClause = filters.length === 1 ? filters[0] : and(...(filters as any[]));

  const orders = await db
    .select()
    .from(Orders)
    .where(whereClause)
    .orderBy(desc(Orders.fecha));

  const products = orders.flatMap((order) => {
    try {
      return JSON.parse(order.productos as string) as OrderProduct[];
    } catch {
      return [];
    }
  });
  const productIds = [...new Set(products.map((product) => product.id))];
  const pasteles = productIds.length
    ? await db
        .select({ id: Pasteles.id, nombre: Pasteles.nombre })
        .from(Pasteles)
        .where(inArray(Pasteles.id, productIds))
    : [];
  const pastelNames = Object.fromEntries(pasteles.map((pastel) => [pastel.id, pastel.nombre]));

  const headers = ["ID", "Nombre", "Productos", "Teléfono", "Email", "Estado", "Sucursal", "Fecha entrega", "Pedido creado"];
  const rows = orders.map((order: Order) => {
    let productSummary = "";
    try {
      const items = JSON.parse(order.productos as string) as OrderProduct[];
      productSummary = items
        .map((item) => `${pastelNames[item.id] ?? item.id} × ${item.cantidad} (${item.presentacion})`)
        .join("; ");
    } catch {}

    return [
      escapeCSV(order.id),
      escapeCSV(order.nombre),
      escapeCSV(productSummary),
      escapeCSV(order.tel),
      escapeCSV(order.email),
      escapeCSV(order.estado),
      escapeCSV(order.sucursal),
      escapeCSV(formatCSVDate(order.fecha)),
      escapeCSV(formatCSVDate(order.creado)),
    ];
  });

  const csv = [headers.map(escapeCSV).join(","), ...rows.map((row) => row.join(","))].join("\r\n");
  const estadoFilename = estado === "Errores" ? "errores" : estado.toLowerCase();
  const filename = [
    "pedidos",
    fechaEntrega && `entrega-${fechaEntrega}`,
    fechaPedido && `creado-${fechaPedido}`,
    estado && `estado-${estadoFilename}`,
  ]
    .filter(Boolean)
    .join("-");

  return new Response("\uFEFF" + csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
