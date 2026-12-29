type Hm = { hour: number; minute: number };

type BranchOpening = {
  open: Hm;
  saturday?: Hm;
  sunday?: Hm;
};

const h = (hour: number, minute = 0): Hm => ({ hour, minute });

// Hora a la que abren los pedidos online de cada sucursal (según María):
// todas a las 9:00 a. m., excepto Paseo La Fe (11:00 a. m.) y, los domingos,
// Carranza (1:00 p. m.) y Herradura Pastelería (10:00 a. m.).
export const BRANCH_OPENING: Record<string, BranchOpening> = {
  "41": { open: h(9) }, // Colorines
  "43": { open: h(9) }, // Cumbres
  "44": { open: h(9) }, // Serena
  "49": { open: h(11) }, // Paseo La Fe
  "50": { open: h(9), sunday: h(13) }, // Carranza (Saltillo)
  "51": { open: h(9) }, // Apodaca
  "55": { open: h(9) }, // Qin
  "75": { open: h(9) }, // Santa Catarina
  "106": { open: h(9) }, // Villa de Santiago
  "109": { open: h(9) }, // Parque Centro (Saltillo)
  "518": { open: h(9) }, // San Nicolás
  "520": { open: h(9) }, // Pastelería Parque Centro
  "521": { open: h(9) }, // Encino (Contry)
  "536": { open: h(9), sunday: h(10) }, // Herradura Pastelería
  "560": { open: h(9) }, // La Proeza
};

// Los pedidos abren justo a la hora de apertura (sin minutos de espera).
export const ORDERING_DELAY_MINUTES = 0;

// Horario especial para hacer pedidos en días festivos (fecha de hoy "MM-DD").
// Postrería = todas las sucursales excepto las pastelerías 536 y 520.
type HolidayHours = { open: Hm; close: Hm };
export const HOLIDAY_ORDERING_HOURS: Record<
  string,
  { postreria: HolidayHours; pasteleria: HolidayHours }
> = {
  "12-24": {
    postreria: { open: h(8, 30), close: h(18) },
    pasteleria: { open: h(9), close: h(19) },
  },
  "12-25": {
    postreria: { open: h(13), close: h(22) },
    pasteleria: { open: h(10), close: h(17) },
  },
  "12-31": {
    postreria: { open: h(8, 30), close: h(19) },
    pasteleria: { open: h(9), close: h(19) },
  },
  "01-01": {
    postreria: { open: h(13), close: h(22) },
    pasteleria: { open: h(10), close: h(17) },
  },
};

const PASTELERIAS = ["536", "520"];

function getHolidayHours(
  sucursalId: string | undefined,
  monthDay?: string,
): HolidayHours | null {
  const day = monthDay ? HOLIDAY_ORDERING_HOURS[monthDay] : undefined;
  if (!day) return null;
  return PASTELERIAS.includes(sucursalId?.trim() ?? "")
    ? day.pasteleria
    : day.postreria;
}

export function getOrderingStart(
  sucursalId: string | undefined,
  dayOfWeek: number,
  monthDay?: string,
): Hm | null {
  const holiday = getHolidayHours(sucursalId, monthDay);
  if (holiday) return holiday.open;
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
  monthDay?: string,
): string | null {
  const start = getOrderingStart(sucursalId, dayOfWeek, monthDay);
  if (!start) return null;

  const notYet =
    hour < start.hour || (hour === start.hour && minute < start.minute);
  return notYet ? formatHm(start) : null;
}

// Se cierra la puerta 30 minutos antes de la hora de cierre, porque la sesión
// de pago de Stripe dura al menos 30 minutos: así un pago iniciado a tiempo
// termina antes de la hora real de cierre.
export const ORDERING_CLOSE_MARGIN_MINUTES = 30;

function minusMargin({ hour, minute }: Hm): Hm {
  const total = hour * 60 + minute - ORDERING_CLOSE_MARGIN_MINUTES;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

// Hora límite para pagar en línea. Cierre base: 8:00 p.m. en todas las
// sucursales (6:00 p.m. los domingos en las pastelerías 536 y 520), o el cierre
// del horario especial en días festivos; se resta el margen de 30 minutos.
export function getOrderingCutoff(
  sucursalId: string | undefined,
  dayOfWeek: number,
  monthDay?: string,
): { hour: number; minute: number; label: string } {
  const cutoff = minusMargin(getBaseClose(sucursalId, dayOfWeek, monthDay));
  return { ...cutoff, label: formatHm(cutoff) };
}

// Cierre de pedidos "oficial" (sin el margen de 30 minutos).
function getBaseClose(
  sucursalId: string | undefined,
  dayOfWeek: number,
  monthDay?: string,
): Hm {
  const holiday = getHolidayHours(sucursalId, monthDay);
  const id = sucursalId?.trim();
  return holiday
    ? holiday.close
    : dayOfWeek === 0 && (id === "536" || id === "520")
      ? { hour: 18, minute: 0 }
      : { hour: 20, minute: 0 };
}

// Hora de apertura real de la sucursal (sin los minutos de espera).
function getStoreOpen(
  sucursalId: string | undefined,
  dayOfWeek: number,
  monthDay?: string,
): Hm | null {
  const holiday = getHolidayHours(sucursalId, monthDay);
  if (holiday) return holiday.open;
  const opening = sucursalId ? BRANCH_OPENING[sucursalId.trim()] : undefined;
  if (!opening) return null;
  return dayOfWeek === 0
    ? (opening.sunday ?? opening.open)
    : dayOfWeek === 6
      ? (opening.saturday ?? opening.open)
      : opening.open;
}

// Estado del horario de pedidos para una sucursal. `now` debe ser una fecha
// ya expresada en hora de Monterrey (ver getMonterreyNow).
export function getOrderingStatus(sucursalId: string | undefined, now: Date) {
  const dayOfWeek = now.getDay();
  const monthDay = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const start = getOrderingStart(sucursalId, dayOfWeek, monthDay);
  const cutoff = getOrderingCutoff(sucursalId, dayOfWeek, monthDay);
  const storeOpen = getStoreOpen(sucursalId, dayOfWeek, monthDay);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const beforeOpen = start ? minutes < start.hour * 60 + start.minute : false;
  const afterClose = minutes >= cutoff.hour * 60 + cutoff.minute;
  return {
    isOpen: !beforeOpen && !afterClose,
    beforeOpen,
    afterClose,
    openLabel: start ? formatHm(start) : null,
    closeLabel: cutoff.label,
    // Horario que se muestra al cliente: apertura real y cierre oficial,
    // sin los minutos de espera ni el margen de 30 minutos.
    storeOpenLabel: storeOpen ? formatHm(storeOpen) : null,
    storeCloseLabel: formatHm(getBaseClose(sucursalId, dayOfWeek, monthDay)),
    holiday: Boolean(HOLIDAY_ORDERING_HOURS[monthDay]),
  };
}

export function getMonterreyNow(): Date {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "America/Monterrey" }),
  );
}
