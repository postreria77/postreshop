import { useEffect, useState } from "react";
import { getCakePromotionPercent } from "@/lib/cakePromotions";

export function useCakePromotion() {
  const [percent, setPercent] = useState(getCakePromotionPercent);

  useEffect(() => {
    const refresh = () => setPercent(getCakePromotionPercent());
    refresh();
    const interval = setInterval(refresh, 1000);
    return () => clearInterval(interval);
  }, []);

  return percent;
}
