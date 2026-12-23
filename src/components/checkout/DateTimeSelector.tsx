import { useState, useMemo } from "react";
import { DatePicker, TimeInput } from "@heroui/react";
import { today, getLocalTimeZone, Time } from "@internationalized/date";
import type { DisabledDateTime } from "db/config";
import FormInputError from "@/components/checkout/FormInputError";
import { getOrderingNotOpenYet } from "@/lib/orderingHours";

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
    const isSunday = todayDow === 0;
    const isSaturday = todayDow === 6;

    const after = (h: number, m = 0) =>
      currentHour > h || (currentHour === h && currentMinute >= m);

    let extraDays = 1;

    switch (selectedSucursalId) {
      case "49": // Paseo La Fe — cierra 8pm todos los días
        extraDays = after(20) ? 2 : 1;
        break;

      case "536": // Herradura — 8:30pm, Dom 6pm
        if (isSunday) {
          extraDays = after(18) ? 2 : 1;
        } else {
          extraDays = after(20, 30) ? 2 : 1;
        }
        break;

      case "520": // Pastelería Saltillo — 8:30pm, Dom 6pm
        if (isSaturday) {
          extraDays = 2;
        } else if (isSunday) {
          extraDays = after(18) ? 2 : 1;
        } else {
          extraDays = after(20, 30) ? 2 : 1;
        }
        break;

      case "109": // Parque Centro — 9:30pm, Sáb→no Dom
        if (isSaturday) {
          extraDays = 2;
        } else {
          extraDays = after(21, 30) ? 2 : 1;
        }
        break;

      default:
        // Carranza (50) y resto: 9:30pm. Parque Centro y Carranza saltan domingo si se pide en sábado.
        if (["50", "109"].includes(selectedSucursalId) && isSaturday) {
          extraDays = 2;
        } else {
          extraDays = after(21, 30) ? 2 : 1;
        }
        break;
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
        const isPostreriaPastryBranch = ["109", "536"].includes(
      String(selectedSucursalId ?? "").trim(),
    );
    if (isPostreriaPastryBranch) {
      const [, holidayMonth, holidayDay] = formattedSelectedDate.split("-");
      const holidayDate = `${holidayMonth}-${holidayDay}`;
      if (holidayDate === "12-24" || holidayDate === "12-31") {
        return { min: new Time(13), max: new Time(18) };
      }
      if (holidayDate === "12-25" || holidayDate === "01-01") {
        return { min: new Time(13), max: new Time(16) };
      }
    }

    const [, month, day] = formattedSelectedDate.split("-");
    const mmdd = `${month}-${day}`;

    // 24 y 31 de diciembre → 1 pm a 5 pm
    if (mmdd === "12-24" || mmdd === "12-31") {
      return { min: new Time(13), max: new Time(17) };
    }

    // 25 de diciembre → 1 pm a 9 pm
    if (mmdd === "12-25") {
      return { min: new Time(13), max: new Time(21) };
    }

    // 1 de enero → 1 pm a 9 pm
    if (mmdd === "01-01") {
      return { min: new Time(13), max: new Time(21) };
    }

    return null;
  };

  const isDateUnavailable = (date: any): boolean => {
    const formattedSelectedDate = formatDateToString(date);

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
  };

  const handleTimeChange = (newTime: any) => {
    setTime(newTime);
    onTimeChange?.(newTime);
  };
  const notOpenUntil = (() => {
    const mty = new Date(
      new Date().toLocaleString("en-US", { timeZone: "America/Monterrey" }),
    );
    return getOrderingNotOpenYet(
      selectedSucursalId,
      mty.getDay(),
      mty.getHours(),
      mty.getMinutes(),
    );
  })();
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
          maxValue={today(getLocalTimeZone()).add({ days: 30 }) as any}
          minValue={minimumDate as any}
          isDateUnavailable={isDateUnavailable}
          isRequired
          radius="sm"
          errorMessage={"Selecciona una fecha"}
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
        />
      </div>
      {notOpenUntil && (
        <p className="col-span-2 text-sm text-amber-700" role="status">
          Los pedidos en esta sucursal abren a las {notOpenUntil}. Puedes armar
          tu pedido, pero no podrás pagarlo hasta esa hora.
        </p>
      )}
    </div>
  );
}
