/**
 * Temporarily unavailable cake presentations, globally across all branches.
 * Remove an entry here when that presentation is back in stock.
 */
const SOLD_OUT_PRESENTATIONS = new Set<string>([
  "189:tradicional", // Charol grande
  "123:tradicional", // Cheesecake Brownie grande
  "358:gift", // Ferrero Gift
  "647:tradicional", // Zanahoria grande
  "218:tradicional", // Cheesecake Plátano grande
  "484:gift", // Pecan Gift
  "494:gift", // Pistache Gift
]);

export function isSoldOutPresentation(
  productId: string,
  presentation: string,
): boolean {
  return SOLD_OUT_PRESENTATIONS.has(`${productId}:${presentation}`);
}
