import { useState, useMemo } from "react";
import { DatePicker, TimeInput } from "@heroui/react";
import {
  today,
  getLocalTimeZone,
  parseDate,
  Time,
} from "@internationalized/date";
import { useStore } from "@nanostores/react";
import { cartItems } from "@/store";
import type { DisabledDateTime } from "db/config";
import FormInputError from "@/components/checkout/FormInputError";
import { getOrderingCutoff } from "@/lib/orderingHours";
import {
  ROSCA_DATES,
  ROSCA_FIRST_DAY,
  ROSCA_LAST_DAY,
  getRoscaTimeWindow,
} from "@/lib/specialOrderConditions";

type DateTimeSelectorProps = {
  disabledDates: DisabledDateTime[];
  inputErrors: Record<string, string[]>;
  selectedSucursalId?: string;
  onDateChange?: (date: any) => void;
  onTimeChange?: (time: any) => void;
};

export function DateTimeSelector({
  disabledDates,
  inputErrors,
  selectedSucursalId,
  onDateChange,
  onTimeChange,
}: DateTimeSelectorProps) {
  const [date, setDate] = useState<any>(null);
  const [time, setTime] = useState<any>(new Time(13));

  // 🫓 Roscas de Reyes: solo se pueden recoger del 3 al 6 de enero de 2027
  const $items = useStore(cartItems);
  const hasRosca = Object.values($items).some(
    (item) => item.category === "roscas",
  );

  // 📅 Fecha mínima según sucursal y hora actual (horario normal)
  const minimumDate = useMemo(() => {
    const monterreyTimeZone = "America/Monterrey";
    const now = new Date();

    const monterreyTime = new Intl.DateTimeFormat("en-CA", {
      timeZone: monterreyTimeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const currentHour = parseInt(
      monterreyTime.find((part) => part.type === "hour")?.value || "0",
    );
    const currentMinute = parseInt(
      monterreyTime.find((part) => part.type === "minute")?.value || "0",
    );

    const monterreyDate = new Date().toLocaleDateString("en-CA", {
      timeZone: monterreyTimeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });

    const [year, month, day] = monterreyDate.split("-").map(Number);
    const monterreyDateObj = new Date(year, month - 1, day);
    const todayDow = monterreyDateObj.getDay(); // 0=Dom, 6=Sáb
    const isSaturday = todayDow === 6;

    const after = (h: number, m = 0) =>
      currentHour > h || (currentHour === h && currentMinute >= m);

    let extraDays = 1;

    // Cierre de pedidos: 8:00 p.m. (pastelerías 536/520: domingo 6:00 p.m.).
    // Carranza (50), Parque Centro (109), Pastelería Parque Centro (520) y
    // Herradura (536) no reciben pedidos hechos en sábado para el domingo.
    const cutoff = getOrderingCutoff(
      selectedSucursalId,
      todayDow,
      `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    );
    if (["50", "109", "520", "536"].includes(selectedSucursalId ?? "") && isSaturday) {
      extraDays = 2;
    } else {
      extraDays = after(cutoff.hour, cutoff.minute) ? 2 : 1;
    }

    return today(getLocalTimeZone()).add({ days: extraDays });
  }, [selectedSucursalId]);

  const formatDateToString = (date: any): string => {
    if (date instanceof Date) {
      return date.toISOString().split("T")[0];
    } else {
      const month = date.month.toString().padStart(2, "0");
      const day = date.day.toString().padStart(2, "0");
      return `${date.year}-${month}-${day}`;
    }
  };

  // 🔔 Ventana especial de horarios para 24, 25, 31 dic y 1 ene
  const getSpecialTimeWindow = (
    selectedDate: any,
  ): { min: Time; max: Time } | null => {
    if (!selectedDate) return null;

    const formattedSelectedDate = formatDateToString(selectedDate);
    const [, month, day] = formattedSelectedDate.split("-");
    const mmdd = `${month}-${day}`;

    // Pastelerías: Herradura (536) y Pastelería Parque Centro (520)
    const isPastryBranch = ["536", "520"].includes(
      String(selectedSucursalId ?? "").trim(),
    );

    // Roscas: horario según día y sucursal (ver getRoscaTimeWindow)
    if (hasRosca) {
      const roscaWindow = getRoscaTimeWindow(
        formattedSelectedDate,
        selectedSucursalId,
      );
      if (roscaWindow) {
        return {
          min: new Time(roscaWindow.startHour),
          max: new Time(roscaWindow.endHour),
        };
      }
    }

    // 30 dic → 1 pm a 8 pm (todas)
    if (mmdd === "12-30") {
      return { min: new Time(13), max: new Time(20) };
    }

    // 31 dic → 1 pm a 6 pm (todas)
    if (mmdd === "12-31") {
      return { min: new Time(13), max: new Time(18) };
    }

    // 1 ene → Postrería 1 pm a 8 pm, Pastelerías 1 pm a 4 pm
    if (mmdd === "01-01") {
      return { min: new Time(13), max: new Time(isPastryBranch ? 16 : 20) };
    }

    return null;
  };

  const isDateUnavailable = (date: any): boolean => {
    const formattedSelectedDate = formatDateToString(date);

    if (hasRosca && !ROSCA_DATES.includes(formattedSelectedDate)) {
      return true;
    }

    return disabledDates.some((disabledDate) => {
      if (disabledDate.date !== formattedSelectedDate) {
        return false;
      }

      if (disabledDate.dayDisabled === true) {
        return true;
      }

      if (
        disabledDate.sucursales &&
        !disabledDate.productos &&
        selectedSucursalId
      ) {
        let sucursalesArray;
        if (Array.isArray(disabledDate.sucursales)) {
          sucursalesArray = disabledDate.sucursales;
        } else if (typeof disabledDate.sucursales === "string") {
          try {
            sucursalesArray = JSON.parse(disabledDate.sucursales);
          } catch {
            sucursalesArray = [];
          }
        } else {
          sucursalesArray = [];
        }

        return sucursalesArray.includes(selectedSucursalId);
      }

      return false;
    });
  };

  const validateTime = (value: any): true | string | string[] => {
    if (!date) return true;

    const formattedSelectedDate = formatDateToString(date);
    const matchingDateEntry = disabledDates.find(
      (dt) => dt.date === formattedSelectedDate,
    );

    if (!matchingDateEntry) return true;

    if (matchingDateEntry.dayDisabled) {
      return "La fecha está agotada";
    }

    if (matchingDateEntry.time) {
      const disabledTimes = matchingDateEntry.time.split(",");
      const selectedTimeStr = `${value.hour}:00`;
      if (disabledTimes.includes(selectedTimeStr)) {
        return "La hora está agotada";
      }
    }

    return true;
  };

  const handleDateChange = (newDate: any) => {
    setDate(newDate);
    onDateChange?.(newDate);

    // Si la hora elegida queda fuera de la ventana de ese día, sube al mínimo
    const window = getSpecialTimeWindow(newDate);
    if (window && time && time.hour < window.min.hour) {
      setTime(window.min);
      onTimeChange?.(window.min);
    }
  };

  const handleTimeChange = (newTime: any) => {
    setTime(newTime);
    onTimeChange?.(newTime);
  };
  // 🔔 Calcular ventana de horarios según la fecha seleccionada
  const SUCURSALES_CIERRE9 = ["50", "109", "520", "536"];
  const specialTimeWindow = getSpecialTimeWindow(date);
  const minTime = specialTimeWindow ? specialTimeWindow.min : new Time(13);
  const defaultMaxTime =
    selectedSucursalId && SUCURSALES_CIERRE9.includes(selectedSucursalId)
      ? new Time(21)
      : new Time(22);
  const maxTime = specialTimeWindow ? specialTimeWindow.max : defaultMaxTime;
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <DatePicker
          name="fecha"
          id="fecha"
          label="Fecha"
          value={date}
          onChange={handleDateChange}
          maxValue={
            (hasRosca
              ? parseDate(ROSCA_LAST_DAY)
              : today(getLocalTimeZone()).add({ days: 30 })) as any
          }
          minValue={
            (hasRosca ? parseDate(ROSCA_FIRST_DAY) : minimumDate) as any
          }
          placeholderValue={
            hasRosca ? (parseDate(ROSCA_FIRST_DAY) as any) : undefined
          }
          isDateUnavailable={isDateUnavailable}
          isRequired
          radius="sm"
          errorMessage={"Selecciona una fecha"}
          classNames={{ errorMessage: "text-sm font-medium" }}
        />
        {inputErrors.fecha && (
          <FormInputError error={inputErrors.fecha} name="fecha" />
        )}
      </div>
      <div>
        <TimeInput
          name="hora"
          id="hora"
          aria-describedby="error-hora"
          label="Hora"
          value={time}
          onChange={handleTimeChange}
          minValue={minTime as any}
          maxValue={maxTime as any}
          granularity="hour"
          defaultValue={minTime as any}
          isRequired
          radius="sm"
          validate={validateTime}
          classNames={{ errorMessage: "text-sm font-medium" }}
        />
      </div>
    </div>
  );
}
