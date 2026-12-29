import { actions, isInputError } from "astro:actions";
import { navigate } from "astro:transitions/client";
import { useActionState, useEffect, useState } from "react";
import { experimental_withState as withState } from "@astrojs/react/actions";

import CheckoutProductsInput from "@/components/checkout/CheckoutProductsInput";
import FormInputError from "@/components/checkout/FormInputError";
import { DateTimeSelector } from "@/components/checkout/DateTimeSelector";
import type { Sucursal, DisabledDateTime } from "db/config";
import { getMonterreyNow, getOrderingStatus } from "@/lib/orderingHours";

import { Input, Select, SelectItem, Spinner } from "@heroui/react";
import {
  PRESENTACIONES_DISCOUNT,
  PRESENTACIONES_PRICE,
} from "@/lib/pricesConfig";

type CheckoutFormProps = {
  sucursales: Sucursal[];
  disabledDates: DisabledDateTime[];
  test?: Boolean;
};

// Si todavía no abre: dice la hora de apertura. Si ya cerró: dice "mañana".
function ClosedNotice({ openLabel }: { openLabel: string | null }) {
  const linkClass =
    "inline-flex size-9 items-center justify-center rounded-full bg-amber-200/70 text-amber-900 transition hover:bg-amber-300";
  return (
    <div
      className="flex items-center justify-between gap-4 rounded-sm bg-amber-100 px-4 py-3 text-amber-900"
      role="status"
    >
      <p className="text-sm leading-snug">
        <strong className="font-semibold">Tienda Cerrada.</strong> Pide tus
        pasteles favoritos{" "}
        {openLabel ? `a partir de las ${openLabel}.` : "el día de mañana."}
      </p>
      <div className="flex shrink-0 gap-2">
        <a
          href="https://instagram.com/lapostreria77"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Ir a Instagram"
          className={linkClass}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M11.999 7.377a4.623 4.623 0 1 0 0 9.248a4.623 4.623 0 0 0 0-9.248zm0 7.627a3.004 3.004 0 1 1 0-6.008a3.004 3.004 0 0 1 0 6.008z"
              fill="currentColor"
            />
            <circle cx="16.806" cy="7.207" r="1.078" fill="currentColor" />
            <path
              d="M20.533 6.111A4.605 4.605 0 0 0 17.9 3.479a6.606 6.606 0 0 0-2.186-.42c-.963-.042-1.268-.054-3.71-.054s-2.755 0-3.71.054a6.554 6.554 0 0 0-2.184.42a4.6 4.6 0 0 0-2.633 2.632a6.585 6.585 0 0 0-.419 2.186c-.043.962-.056 1.267-.056 3.71c0 2.442 0 2.753.056 3.71c.015.748.156 1.486.419 2.187a4.61 4.61 0 0 0 2.634 2.632a6.584 6.584 0 0 0 2.185.45c.963.042 1.268.055 3.71.055s2.755 0 3.71-.055a6.615 6.615 0 0 0 2.186-.419a4.613 4.613 0 0 0 2.633-2.633c.263-.7.404-1.438.419-2.186c.043-.962.056-1.267.056-3.71s0-2.753-.056-3.71a6.581 6.581 0 0 0-.421-2.217zm-1.218 9.532a5.043 5.043 0 0 1-.311 1.688a2.987 2.987 0 0 1-1.712 1.711a4.985 4.985 0 0 1-1.67.311c-.95.044-1.218.055-3.654.055c-2.438 0-2.687 0-3.655-.055a4.96 4.96 0 0 1-1.669-.311a2.985 2.985 0 0 1-1.719-1.711a5.08 5.08 0 0 1-.311-1.669c-.043-.95-.053-1.218-.053-3.654c0-2.437 0-2.686.053-3.655a5.038 5.038 0 0 1 .311-1.687c.305-.789.93-1.41 1.719-1.712a5.01 5.01 0 0 1 1.669-.311c.951-.043 1.218-.055 3.655-.055s2.687 0 3.654.055a4.96 4.96 0 0 1 1.67.311a2.991 2.991 0 0 1 1.712 1.712a5.08 5.08 0 0 1 .311 1.669c.043.951.054 1.218.054 3.655c0 2.436 0 2.698-.043 3.654h-.011z"
              fill="currentColor"
            />
          </svg>
        </a>
        <a
          href="https://facebook.com/lapostreria77"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Ir a Facebook"
          className={linkClass}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M13.397 20.997v-8.196h2.765l.411-3.209h-3.176V7.548c0-.926.258-1.56 1.587-1.56h1.684V3.127A22.336 22.336 0 0 0 14.201 3c-2.444 0-4.122 1.492-4.122 4.231v2.355H7.332v3.209h2.753v8.202h3.312z"
              fill="currentColor"
            />
          </svg>
        </a>
      </div>
    </div>
  );
}

export function CheckoutForm({
  sucursales,
  disabledDates,
  test = false,
}: CheckoutFormProps) {
  const [{ data, error }, action, isPending] = useActionState(
    withState(actions.orders.create),
    {
      data: { message: "", url: "" },
      error: undefined,
    },
  );

  const [selectedSucursal, setSelectedSucursal] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<any>(null);

  // Horario de pedidos de la sucursal elegida (se revisa cada 30 segundos)
  const [now, setNow] = useState<Date>(() => getMonterreyNow());
  useEffect(() => {
    const id = setInterval(() => setNow(getMonterreyNow()), 30_000);
    return () => clearInterval(id);
  }, []);
  const status = selectedSucursal
    ? getOrderingStatus(selectedSucursal, now)
    : null;
  const ordersClosed = status ? !status.isOpen : false;
  // Antes de elegir sucursal: se considera cerrado si todas están cerradas.
  const allClosed =
    sucursales.length > 0 &&
    sucursales.every((sucursal) => !getOrderingStatus(sucursal.id, now).isOpen);
  const showClosed = selectedSucursal ? ordersClosed : allClosed;
  // Hora de apertura si aún no abren pedidos; null si ya cerraron (dice "mañana").
  const allBeforeOpen =
    sucursales.length > 0 &&
    sucursales.every((sucursal) => getOrderingStatus(sucursal.id, now).beforeOpen);
  const beforeOpenLabel = selectedSucursal
    ? status?.beforeOpen
      ? status.openLabel
      : null
    : allBeforeOpen
      ? "9:00 a.m."
      : null;
  const blurClasses =
    "pointer-events-none select-none opacity-50 blur-[3px]";
  // Form state to persist values on error
  const [formData, setFormData] = useState({
    nombre: "",
    apellido: "",
    tel: "",
    email: "",
  });

  const handleSucursalChange = (keys: "all" | Set<React.Key>) => {
    if (keys !== "all" && keys.size > 0) {
      const sucursalId = Array.from(keys)[0] as string;
      setSelectedSucursal(sucursalId);
    } else {
      setSelectedSucursal("");
    }
  };

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const inputErrors = isInputError(error) ? error.fields : {};
  const actionError = !isInputError(error) ? error : undefined;
  const [cartError, setCartError] = useState<string>("");

  if (data?.url && !error) {
    return navigate(data.url);
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget;
    const productosInput = form.querySelector<HTMLInputElement>('input[name="productos"]');
    if (!productosInput) return;
    try {
      const productos = JSON.parse(productosInput.value);
      if (!Array.isArray(productos) || productos.length === 0) {
        e.preventDefault();
        setCartError("Tu carrito está vacío. Agrega productos antes de continuar.");
      } else {
        setCartError("");
      }
    } catch {
      e.preventDefault();
      setCartError("Error al leer el carrito. Recarga la página e intenta de nuevo.");
    }
  };

  return (
    <form className="sticky top-32 space-y-4" method="POST" action={action} onSubmit={handleSubmit}>
      {test ? (
        <input
          type="hidden"
          hidden
          name="productos"
          value={JSON.stringify([
            {
              id: "358",
              id_pasteleria: "98",
              cantidad: 1,
              precio:
                PRESENTACIONES_PRICE.tradicional -
                PRESENTACIONES_DISCOUNT.tradicional,
              stripePriceId: "price_1R1ZPq2N0hejjjHDsXDKhJbn",
              presentacion: "gift",
            },
          ])}
        />
      ) : (
        <CheckoutProductsInput selectedDate={selectedDate} />
      )}
      {showClosed && (
        <ClosedNotice
          openLabel={
            beforeOpenLabel
              ? beforeOpenLabel.replace("a.m.", "a. m.").replace("p.m.", "p. m.")
              : null
          }
        />
      )}
      <fieldset
        disabled={!selectedSucursal && allClosed}
        className={`space-y-4 transition ${!selectedSucursal && allClosed ? blurClasses : ""}`}
      >
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Input
            type="text"
            name="nombre"
            id="nombre"
            aria-describedby="error-nombre"
            label="Nombre"
            isRequired
            radius="sm"
            errorMessage={"Ingresa un nombre"}
            value={formData.nombre}
            onChange={(e) => handleInputChange("nombre", e.target.value)}
          />
          {inputErrors.nombre && (
            <FormInputError error={inputErrors.nombre} name="nombre" />
          )}
        </div>
        <div>
          <Input
            type="text"
            name="apellido"
            id="apellido"
            aria-describedby="error-apellido"
            label="Apellido"
            radius="sm"
            value={formData.apellido}
            onChange={(e) => handleInputChange("apellido", e.target.value)}
          />
          {inputErrors.apellido && (
            <FormInputError error={inputErrors.apellido} name="apellido" />
          )}
        </div>
      </div>
      <div>
        <Input
          type="tel"
          name="tel"
          id="tel"
          aria-describedby="error-tel"
          label="Teléfono"
          isRequired
          radius="sm"
          errorMessage={"Ingresa un teléfono"}
          value={formData.tel}
          onChange={(e) => handleInputChange("tel", e.target.value)}
        />
        {inputErrors.tel && (
          <FormInputError error={inputErrors.tel} name="tel" />
        )}
      </div>
      <div>
        <Input
          type="email"
          name="email"
          id="email"
          aria-describedby="error-email"
          label="Email"
          isRequired
          radius="sm"
          errorMessage={"Ingresa un email"}
          value={formData.email}
          onChange={(e) => handleInputChange("email", e.target.value)}
        />
        {inputErrors.email && (
          <FormInputError error={inputErrors.email} name="email" />
        )}
      </div>
      <div>
        <Select
          name="sucursal"
          label="Selecciona una Sucursal"
          isRequired
          radius="sm"
          errorMessage={"Selecciona una sucursal"}
          onSelectionChange={handleSucursalChange}
        >
          {sucursales.map((sucursal) => (
            <SelectItem value={sucursal.id} key={sucursal.id}>
              {sucursal.name}
            </SelectItem>
          ))}
        </Select>
        {inputErrors.sucursal && (
          <FormInputError error={inputErrors.sucursal} name="sucursal" />
        )}
      </div>
      </fieldset>
      <fieldset
        disabled={showClosed}
        className={`space-y-4 transition ${showClosed ? blurClasses : ""}`}
        aria-disabled={showClosed}
      >
      <DateTimeSelector
        disabledDates={disabledDates}
        inputErrors={inputErrors}
        selectedSucursalId={selectedSucursal}
        onDateChange={setSelectedDate}
      />
      {cartError && (
        <FormInputError error={cartError} name="cart" />
      )}
      {actionError?.message && (
        <FormInputError error={actionError.message} name="form" />
      )}
      <button
        type="submit"
        disabled={showClosed}
        className={`${
          isPending ? "bg-brand bg-opacity-25" : "bg-light bg-opacity-5"
        } relative mt-4 w-full rounded-sm border border-light border-opacity-25 py-3 text-center leading-none transition duration-75 ease-out ~px-2/4 hover:border-brand hover:border-opacity-50 hover:bg-brand hover:bg-opacity-15 hover:text-brand-2 focus:outline-brand`}
      >
        {isPending ? (
          <div className="mr-4 flex items-center justify-center gap-2">
            <Spinner size="sm" color="current" />
            <span>Procesando...</span>
          </div>
        ) : (
          <span>Proceder Al Pago</span>
        )}
      </button>
      </fieldset>
    </form>
  );
}
