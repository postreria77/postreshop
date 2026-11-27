export type CakePromotionPercent = 0 | 10 | 20;

export function getCakePromotionPercent(
  now = new Date(),
): CakePromotionPercent {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Monterrey",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  if (date === "2026-11-30") return 20;
  if (date >= "2026-12-01" && date <= "2026-12-31") return 10;
  return 0;
}

export function getPromotionalAmount(
  amount: number,
  percent: CakePromotionPercent,
) {
  return Math.round((amount * (100 - percent)) / 100);
}
