import { describe, expect, it } from "vitest";
import {
  getOrderingNotOpenYet,
  getOrderingStart,
} from "../src/lib/orderingHours";

describe("orderingHours", () => {
  it("abre pedidos a las 9:00 a. m. en todas las sucursales, y a las 11:00 a. m. en Paseo La Fe", () => {
    expect(getOrderingStart("55", 3)).toEqual({ hour: 9, minute: 0 });
    expect(getOrderingStart("44", 3)).toEqual({ hour: 9, minute: 0 });
    expect(getOrderingStart("109", 3)).toEqual({ hour: 9, minute: 0 });
    expect(getOrderingStart("49", 3)).toEqual({ hour: 11, minute: 0 });
  });

  it("sábado y domingo: igual que entre semana, salvo Carranza y Herradura los domingos", () => {
    expect(getOrderingStart("109", 6)).toEqual({ hour: 9, minute: 0 });
    expect(getOrderingStart("109", 0)).toEqual({ hour: 9, minute: 0 });
    expect(getOrderingStart("50", 6)).toEqual({ hour: 9, minute: 0 });
    expect(getOrderingStart("50", 0)).toEqual({ hour: 13, minute: 0 });
    expect(getOrderingStart("536", 6)).toEqual({ hour: 9, minute: 0 });
    expect(getOrderingStart("536", 0)).toEqual({ hour: 10, minute: 0 });
    expect(getOrderingStart("49", 0)).toEqual({ hour: 11, minute: 0 });
  });

  it("bloquea antes de la apertura y permite desde ahí", () => {
    expect(getOrderingNotOpenYet("41", 2, 1, 0)).toBe("9:00 a.m.");
    expect(getOrderingNotOpenYet("41", 2, 8, 59)).toBe("9:00 a.m.");
    expect(getOrderingNotOpenYet("41", 2, 9, 0)).toBeNull();
    expect(getOrderingNotOpenYet("41", 2, 15, 0)).toBeNull();
    expect(getOrderingNotOpenYet("49", 2, 10, 59)).toBe("11:00 a.m.");
    expect(getOrderingNotOpenYet("49", 2, 11, 0)).toBeNull();
  });

  it("no restringe sucursales desconocidas", () => {
    expect(getOrderingNotOpenYet("999", 2, 1, 0)).toBeNull();
  });
});

import { getOrderingCutoff } from "../src/lib/orderingHours";

describe("getOrderingCutoff", () => {
  it("cierra 30 minutos antes de las 8:00 p.m. en todas las sucursales", () => {
    for (const id of ["41", "43", "49", "50", "109", "520", "536", "560"]) {
      expect(getOrderingCutoff(id, 3)).toEqual({
        hour: 19,
        minute: 30,
        label: "7:30 p.m.",
      });
    }
  });

  it("las pastelerías 536 y 520 cierran 30 minutos antes de las 6:00 p.m. el domingo", () => {
    expect(getOrderingCutoff("536", 0)).toMatchObject({ hour: 17, minute: 30 });
    expect(getOrderingCutoff("520", 0)).toMatchObject({ hour: 17, minute: 30 });
    expect(getOrderingCutoff("43", 0)).toMatchObject({ hour: 19, minute: 30 });
  });
});

describe("horario de pedidos en días festivos", () => {
  it("31/12 y 1/1 usan el horario de la imagen (Postrería)", () => {
    expect(getOrderingNotOpenYet("55", 4, 8, 0, "12-31")).toBe("8:30 a.m.");
    expect(getOrderingNotOpenYet("55", 4, 8, 30, "12-31")).toBeNull();
    expect(getOrderingNotOpenYet("44", 5, 12, 59, "01-01")).toBe("1:00 p.m.");
    expect(getOrderingNotOpenYet("44", 5, 13, 0, "01-01")).toBeNull();
    expect(getOrderingCutoff("55", 4, "12-31").label).toBe("6:30 p.m.");
    expect(getOrderingCutoff("55", 5, "01-01").label).toBe("9:30 p.m.");
  });

  it("las pastelerías 536 y 520 tienen su propio horario", () => {
    expect(getOrderingNotOpenYet("536", 4, 8, 59, "12-31")).toBe("9:00 a.m.");
    expect(getOrderingCutoff("520", 4, "12-31").label).toBe("6:30 p.m.");
    expect(getOrderingNotOpenYet("520", 5, 9, 59, "01-01")).toBe("10:00 a.m.");
    expect(getOrderingCutoff("536", 5, "01-01").label).toBe("4:30 p.m.");
  });

  it("otros días no cambian", () => {
    expect(getOrderingNotOpenYet("55", 5, 9, 0, "12-26")).toBeNull();
    expect(getOrderingCutoff("55", 5, "12-26").label).toBe("7:30 p.m.");
  });
});

import { getOrderingStatus } from "../src/lib/orderingHours";

describe("getOrderingStatus", () => {
  // 2026-12-30 es miércoles; 2026-12-31 es festivo
  it("día normal: abierto, antes de abrir y después del cierre", () => {
    const at = (h: number, m: number) => new Date(2026, 11, 30, h, m);
    expect(getOrderingStatus("55", at(8, 59)).isOpen).toBe(false);
    expect(getOrderingStatus("55", at(9, 0)).isOpen).toBe(true);
    expect(getOrderingStatus("55", at(19, 29)).isOpen).toBe(true);
    const closed = getOrderingStatus("55", at(19, 30));
    expect(closed.isOpen).toBe(false);
    expect(closed.closeLabel).toBe("7:30 p.m.");
    expect(closed.holiday).toBe(false);
  });

  it("día festivo usa su horario y lo marca como festivo", () => {
    const st = getOrderingStatus("536", new Date(2026, 11, 31, 12, 0));
    expect(st.holiday).toBe(true);
    expect(st.openLabel).toBe("9:00 a.m.");
    expect(st.closeLabel).toBe("6:30 p.m.");
    expect(st.isOpen).toBe(true);
  });
});

describe("getOrderingStatus: antes de abrir o después de cerrar", () => {
  // 2027-01-02 es sábado; 2027-01-03 es domingo
  it("domingo en Carranza a las 10 a. m.: aún no abre (1:00 p. m.)", () => {
    const st = getOrderingStatus("50", new Date(2027, 0, 3, 10, 0));
    expect(st.isOpen).toBe(false);
    expect(st.beforeOpen).toBe(true);
    expect(st.afterClose).toBe(false);
    expect(st.openLabel).toBe("1:00 p.m.");
  });

  it("sábado a las 8 p. m.: ya cerró (el aviso dice mañana)", () => {
    const st = getOrderingStatus("50", new Date(2027, 0, 2, 20, 0));
    expect(st.isOpen).toBe(false);
    expect(st.beforeOpen).toBe(false);
    expect(st.afterClose).toBe(true);
  });
});

