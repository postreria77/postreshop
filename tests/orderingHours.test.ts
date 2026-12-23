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
