import { db, Orders, Pasteles, like, eq, or, and, inArray, desc } from "astro:db";
import type { APIContext } from "astro";
import type { Order, OrderProduct } from "db/config";

export const prerender = false;

function formatDate(dateString: string): string {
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

function xmlEscape(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function columnName(index: number): string {
  let name = "";
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    name = String.fromCharCode(65 + ((value - 1) % 26)) + name;
  }
  return name;
}

function createWorksheet(rows: string[][]): string {
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
          return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><sheetData>${sheetRows}</sheetData></worksheet>`;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZip(files: { name: string; contents: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const contents = encoder.encode(file.contents);
    const checksum = crc32(contents);
    const localHeader = new Uint8Array(30);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0, true);
    localView.setUint16(8, 0, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, contents.length, true);
    localView.setUint32(22, contents.length, true);
    localView.setUint16(26, name.length, true);

    localParts.push(localHeader, name, contents);

    const centralHeader = new Uint8Array(46);
    const centralView = new DataView(centralHeader.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, contents.length, true);
    centralView.setUint32(24, contents.length, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint32(42, localOffset, true);
    centralParts.push(centralHeader, name);

    localOffset += localHeader.length + name.length + contents.length;
  }

  const centralSize = centralParts.reduce((size, part) => size + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, localOffset, true);

  const output = new Uint8Array(localOffset + centralSize + end.length);
  let offset = 0;
  for (const part of [...localParts, ...centralParts, end]) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function createWorkbook(rows: string[][]): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
  const rootRelationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Pedidos" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const workbookRelationships = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;

  return createZip([
    { name: "[Content_Types].xml", contents: contentTypes },
    { name: "_rels/.rels", contents: rootRelationships },
    { name: "xl/workbook.xml", contents: workbook },
    { name: "xl/_rels/workbook.xml.rels", contents: workbookRelationships },
    { name: "xl/worksheets/sheet1.xml", contents: createWorksheet(rows) },
  ]);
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
  if (estado && !["Pendiente", "Pagado", "Errores"].includes(estado)) {
    return new Response("Estado inválido", { status: 400 });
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
      String(order.id),
      order.nombre,
      productSummary,
      order.tel,
      order.email,
      order.estado,
      order.sucursal,
      formatDate(order.fecha),
      formatDate(order.creado),
    ];
  });

  const spreadsheet = createWorkbook([headers, ...rows]);
  const estadoFilename = estado === "Errores" ? "errores" : estado.toLowerCase();
  const filename = [
    "DASHBOARD",
    "pedidos",
    fechaEntrega && `entrega-${fechaEntrega}`,
    fechaPedido && `creado-${fechaPedido}`,
    estado && `estado-${estadoFilename}`,
  ]
    .filter(Boolean)
    .join("-");

  return new Response(spreadsheet, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
