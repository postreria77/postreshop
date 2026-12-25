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
  it("cierra a las 8:00 p.m. en todas las sucursales", () => {
    for (const id of ["41", "43", "49", "50", "109", "520", "536", "560"]) {
      expect(getOrderingCutoff(id, 3)).toEqual({
        hour: 20,
        minute: 0,
        label: "8:00 p.m.",
      });
    }
  });

  it("las pastelerías 536 y 520 cierran a las 6:00 p.m. el domingo", () => {
    expect(getOrderingCutoff("536", 0).hour).toBe(18);
    expect(getOrderingCutoff("520", 0).hour).toBe(18);
    expect(getOrderingCutoff("43", 0).hour).toBe(20);
  });
});

describe("apertura en días festivos", () => {
  it("el 25/12 y el 1/1 los pedidos abren a las 3:00 p.m. en todas", () => {
    expect(getOrderingNotOpenYet("55", 5, 14, 30, "12-25")).toBe("3:00 p.m.");
    expect(getOrderingNotOpenYet("55", 5, 15, 0, "12-25")).toBeNull();
    expect(getOrderingNotOpenYet("44", 5, 10, 0, "01-01")).toBe("3:00 p.m.");
    expect(getOrderingNotOpenYet("55", 5, 9, 0, "12-26")).toBeNull();
  });
});
