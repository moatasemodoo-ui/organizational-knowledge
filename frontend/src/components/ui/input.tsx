import { useField } from "@/components/ui/field";
import { cn } from "@/utils";
import { Input as InputPrimitive } from "@base-ui/react/input";
import * as React from "react";

function Input({
  className,
  type,
  id,
  ...props
}: React.ComponentProps<"input">) {
  const field = useField();
  const resolvedId = id ?? field?.id;

  return (
    <InputPrimitive
      type={type}
      id={resolvedId}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-lg border border-gray-300 bg-transparent py-2.5 ps-4 pe-4 text-sm font-normal text-gray-800 shadow-theme-xs outline-hidden transition-colors file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-gray-700 placeholder:text-gray-400 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/20 focus-visible:border-brand-300 focus-visible:ring-3 focus-visible:ring-brand-500/20 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none aria-invalid:border-error-500 aria-invalid:ring-3 aria-invalid:ring-error-500/20 focus:aria-invalid:border-error-300 focus:aria-invalid:ring-error-500/20 focus-visible:aria-invalid:border-error-300 focus-visible:aria-invalid:ring-error-500/20 data-[success=true]:border-success-500 data-[success=true]:ring-3 data-[success=true]:ring-success-500/20 focus:data-[success=true]:border-success-300 focus:data-[success=true]:ring-success-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:file:text-gray-300 dark:placeholder:text-white/30 dark:focus:border-brand-800 dark:focus-visible:border-brand-800 dark:disabled:border-gray-700 dark:disabled:bg-gray-800 dark:disabled:text-gray-400 dark:aria-invalid:border-error-500 dark:aria-invalid:ring-error-500/20 dark:focus:aria-invalid:border-error-800 dark:focus-visible:aria-invalid:border-error-800 dark:data-[success=true]:border-success-500 dark:data-[success=true]:ring-success-500/20 dark:focus:data-[success=true]:border-success-800",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
