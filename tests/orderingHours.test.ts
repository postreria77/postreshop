import { describe, expect, it } from "vitest";
import {
  getOrderingNotOpenYet,
  getOrderingStart,
} from "../src/lib/orderingHours";

describe("orderingHours", () => {
  it("abre pedidos 20 minutos después de la apertura", () => {
    expect(getOrderingStart("55", 3)).toEqual({ hour: 8, minute: 20 });
    expect(getOrderingStart("44", 3)).toEqual({ hour: 8, minute: 50 });
    expect(getOrderingStart("49", 3)).toEqual({ hour: 11, minute: 20 });
  });

  it("usa el horario especial de sábado y domingo", () => {
    expect(getOrderingStart("109", 3)).toEqual({ hour: 8, minute: 20 });
    expect(getOrderingStart("109", 6)).toEqual({ hour: 8, minute: 50 });
    expect(getOrderingStart("536", 0)).toEqual({ hour: 10, minute: 20 });
    expect(getOrderingStart("50", 0)).toEqual({ hour: 13, minute: 20 });
  });

  it("bloquea antes de la apertura y permite desde ahí", () => {
    expect(getOrderingNotOpenYet("41", 2, 1, 0)).toBe("9:20 a.m.");
    expect(getOrderingNotOpenYet("41", 2, 9, 19)).toBe("9:20 a.m.");
    expect(getOrderingNotOpenYet("41", 2, 9, 20)).toBeNull();
    expect(getOrderingNotOpenYet("41", 2, 15, 0)).toBeNull();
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
