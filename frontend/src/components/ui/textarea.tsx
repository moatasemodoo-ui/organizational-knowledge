import { useField } from "@/components/ui/field";
import { cn } from "@/utils";
import * as React from "react";

function Textarea({
  className,
  id,
  ...props
}: React.ComponentProps<"textarea">) {
  const field = useField();
  const resolvedId = id ?? field?.id;

  return (
    <textarea
      id={resolvedId}
      data-slot="textarea"
      className={cn(
        "flex min-h-20 w-full min-w-0 rounded-lg border border-gray-300 bg-transparent py-2.5 ps-4 pe-4 text-sm font-normal text-gray-900 shadow-theme-xs outline-hidden transition-colors placeholder:text-gray-400 focus:border-brand-300 focus:ring-3 focus:ring-brand-500/10 focus-visible:border-brand-300 focus-visible:ring-3 focus-visible:ring-brand-500/10 disabled:cursor-not-allowed disabled:border-gray-300 disabled:bg-gray-100 disabled:text-gray-500 disabled:opacity-50 disabled:shadow-none aria-invalid:border-error-300 aria-invalid:ring-3 aria-invalid:ring-error-500/10 focus:aria-invalid:border-error-300 focus:aria-invalid:ring-error-500/10 focus-visible:aria-invalid:border-error-300 focus-visible:aria-invalid:ring-error-500/10 data-[success=true]:border-success-500 data-[success=true]:ring-3 data-[success=true]:ring-success-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30 dark:focus:border-brand-800 dark:focus-visible:border-brand-800 dark:disabled:border-gray-700 dark:disabled:bg-gray-800 dark:disabled:text-gray-400 dark:aria-invalid:border-error-800 dark:focus:aria-invalid:border-error-800 dark:focus-visible:aria-invalid:border-error-800",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
