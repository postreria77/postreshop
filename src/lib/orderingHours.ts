type Hm = { hour: number; minute: number };

type BranchOpening = {
  open: Hm;
  saturday?: Hm;
  sunday?: Hm;
};

const h = (hour: number, minute = 0): Hm => ({ hour, minute });

// Apertura de cada sucursal según Google Maps. Los pedidos online abren
// ORDERING_DELAY_MINUTES después de esa hora.
export const BRANCH_OPENING: Record<string, BranchOpening> = {
  "41": { open: h(9) }, // Colorines
  "43": { open: h(8, 30) }, // Cumbres
  "44": { open: h(8, 30) }, // Serena
  "49": { open: h(11) }, // Paseo La Fe
  "50": { open: h(9), sunday: h(13) }, // Carranza (Saltillo)
  "51": { open: h(8, 30) }, // Apodaca
  "55": { open: h(8) }, // Qin
  "75": { open: h(8, 30) }, // Santa Catarina
  "106": { open: h(8) }, // Villa de Santiago
  "109": { open: h(8), saturday: h(8, 30), sunday: h(8, 30) }, // Parque Centro (Saltillo)
  "518": { open: h(8) }, // San Nicolás
  "520": { open: h(9) }, // Pastelería Parque Centro
  "521": { open: h(8, 30) }, // Encino (Contry)
  "536": { open: h(9), sunday: h(10) }, // Herradura Pastelería
  "560": { open: h(8) }, // La Proeza
};

export const ORDERING_DELAY_MINUTES = 20;

export function getOrderingStart(
  sucursalId: string | undefined,
  dayOfWeek: number,
): Hm | null {
  const opening = sucursalId ? BRANCH_OPENING[sucursalId.trim()] : undefined;
  if (!opening) return null;

  const base =
    dayOfWeek === 0
      ? (opening.sunday ?? opening.open)
      : dayOfWeek === 6
        ? (opening.saturday ?? opening.open)
        : opening.open;

  const total = base.hour * 60 + base.minute + ORDERING_DELAY_MINUTES;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

export function formatHm({ hour, minute }: Hm): string {
  const period = hour >= 12 ? "p.m." : "a.m.";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

// Devuelve la hora de apertura de pedidos (texto) si todavía no abren, o null.
export function getOrderingNotOpenYet(
  sucursalId: string | undefined,
  dayOfWeek: number,
  hour: number,
  minute: number,
): string | null {
  const start = getOrderingStart(sucursalId, dayOfWeek);
  if (!start) return null;

  const notYet =
    hour < start.hour || (hour === start.hour && minute < start.minute);
  return notYet ? formatHm(start) : null;
}
