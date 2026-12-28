import type { OrderProduct } from "db/config";

/** Días en que se pueden recoger las Roscas de Reyes 2027. */
export const ROSCA_DATES = [
  "2027-01-03",
  "2027-01-04",
  "2027-01-05",
  "2027-01-06",
];
export const ROSCA_FIRST_DAY = ROSCA_DATES[0];
export const ROSCA_LAST_DAY = ROSCA_DATES[ROSCA_DATES.length - 1];

/** Pastelería y Postrería de Saltillo: Carranza (50) y Parque Centro (109 y 520). */
const ROSCA_SALTILLO_SUCURSALES = ["50", "109", "520"];

/**
 * Horario de recolección de roscas (hora entera, 24 h).
 * - Saltillo: desde las 2 p. m. del 3 al 6 de enero.
 * - Demás sucursales: 3, 4 y 6 desde la 1 p. m.; el 5 desde las 3 p. m.
 * - Hasta las 8 p. m.
 */
export function getRoscaTimeWindow(
  date: string,
  sucursal?: string | null,
): { startHour: number; endHour: number } | null {
  if (!ROSCA_DATES.includes(date)) return null;
  const isSaltillo = ROSCA_SALTILLO_SUCURSALES.includes(
    String(sucursal ?? "").trim(),
  );
  const startHour = isSaltillo ? 14 : date === "2027-01-05" ? 15 : 13;
  return { startHour, endHour: 20 };
}

export function checkRoscaAvailability(
  products: OrderProduct[],
  date: string,
  time: string,
  sucursal?: string | null,
): { available: boolean; message: string } {
  const isRosca = products.some((product) => product.categoria === "roscas");
  if (!isRosca) return { available: true, message: "" };

  const window = getRoscaTimeWindow(date, sucursal);
  if (!window)
    return {
      available: false,
      message:
        "Solo se pueden realizar pedidos de Rosca para los días 3, 4, 5 y 6 de enero.",
    };

  // Parse time string "HH:mm:ss"
  const [hour, minute] = time.split(":").map(Number);
  const timeInMinutes = hour * 60 + minute;
  const available =
    timeInMinutes >= window.startHour * 60 &&
    timeInMinutes <= window.endHour * 60;

  return {
    available,
    message: `Las roscas de ese día se recogen entre las ${window.startHour}:00 y las ${window.endHour}:00 h.`,
  };
}
