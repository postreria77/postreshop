type FormInputErrorProps = {
  error: string[] | string;
  name: string;
};

export default function FormInputError({ error, name }: FormInputErrorProps) {
  return (
    <p
      id={`error-${name}`}
      className="ml-2 mt-1 inline-block text-sm font-medium leading-snug text-red-500"
    >
      <span className="mr-1.5 inline-flex size-4 items-center justify-center rounded-full bg-red-500 align-middle text-xs text-light">
        i
      </span>
      {error}
    </p>
  );
}

export function FormSuccessMessage({ message }: { message: string }) {
  return (
    <p
      id="form-success"
      className="ml-2 mt-1 inline-block text-sm font-medium leading-snug text-green-500"
    >
      <span className="mr-1.5 inline-flex size-4 items-center justify-center rounded-full bg-green-500 align-middle text-xs text-light">
        i
      </span>
      {message}
    </p>
  );
}
