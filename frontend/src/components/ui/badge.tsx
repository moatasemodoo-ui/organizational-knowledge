import { cn } from "@/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";

const badgeVariants = cva(
  "group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1 font-medium whitespace-nowrap transition-colors select-none [&>svg]:pointer-events-none [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        light: "",
        solid: "",
        ghost: "bg-transparent",
      },
      color: {
        primary: "",
        success: "",
        error: "",
        warning: "",
        info: "",
        gray: "",
        light: "",
        dark: "",
      },
      size: {
        sm: "h-5.5 rounded-full px-2.5 py-0.5 text-theme-xs [&:has(>svg:first-child)]:ps-1.5 [&:has(>svg:last-child)]:pe-1.5 [&>svg]:size-3",
        default:
          "h-6 rounded-full px-2.5 py-0.5 text-sm [&:has(>svg:first-child)]:ps-2 [&:has(>svg:last-child)]:pe-2 [&>svg]:size-3.5",
        lg: "h-7 rounded-full px-3 py-1 text-sm [&:has(>svg:first-child)]:ps-2.5 [&:has(>svg:last-child)]:pe-2.5 [&>svg]:size-3.5",
      },
    },
    compoundVariants: [
      // Ghost size overrides
      {
        variant: "ghost",
        className:
          "px-0 py-0 [&:has(>svg:first-child)]:ps-0 [&:has(>svg:last-child)]:pe-0",
      },
      // Primary
      {
        variant: "light",
        color: "primary",
        className:
          "bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-400",
      },
      {
        variant: "solid",
        color: "primary",
        className: "bg-brand-500 text-white dark:text-white",
      },
      {
        variant: "ghost",
        color: "primary",
        className: "text-brand-500 dark:text-brand-400",
      },
      // Success
      {
        variant: "light",
        color: "success",
        className:
          "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-500",
      },
      {
        variant: "solid",
        color: "success",
        className: "bg-success-500 text-white dark:text-white",
      },
      {
        variant: "ghost",
        color: "success",
        className: "text-success-600 dark:text-success-500",
      },
      // Error
      {
        variant: "light",
        color: "error",
        className:
          "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-500",
      },
      {
        variant: "solid",
        color: "error",
        className: "bg-error-500 text-white dark:text-white",
      },
      {
        variant: "ghost",
        color: "error",
        className: "text-error-600 dark:text-error-500",
      },
      // Warning
      {
        variant: "light",
        color: "warning",
        className:
          "bg-warning-50 text-warning-600 dark:bg-warning-500/15 dark:text-orange-400",
      },
      {
        variant: "solid",
        color: "warning",
        className: "bg-warning-500 text-white dark:text-white",
      },
      {
        variant: "ghost",
        color: "warning",
        className: "text-warning-600 dark:text-orange-400",
      },
      // Info
      {
        variant: "light",
        color: "info",
        className:
          "bg-blue-light-50 text-blue-light-500 dark:bg-blue-light-500/15 dark:text-blue-light-500",
      },
      {
        variant: "solid",
        color: "info",
        className: "bg-blue-light-500 text-white dark:text-white",
      },
      {
        variant: "ghost",
        color: "info",
        className: "text-blue-light-500",
      },
      // Gray
      {
        variant: "light",
        color: "gray",
        className:
          "bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-white/80",
      },
      {
        variant: "solid",
        color: "gray",
        className: "bg-gray-700 text-white dark:bg-gray-700 dark:text-white",
      },
      {
        variant: "ghost",
        color: "gray",
        className: "text-gray-700 dark:text-gray-300",
      },
      // Light (alias)
      {
        variant: "light",
        color: "light",
        className:
          "bg-gray-100 text-gray-700 dark:bg-white/5 dark:text-white/80",
      },
      {
        variant: "solid",
        color: "light",
        className: "bg-gray-400 text-white dark:bg-white/5 dark:text-white/80",
      },
      {
        variant: "ghost",
        color: "light",
        className: "text-gray-700 dark:text-gray-300",
      },
      // Dark (alias)
      {
        variant: "light",
        color: "dark",
        className:
          "bg-gray-500 text-white dark:bg-white/5 dark:text-white",
      },
      {
        variant: "solid",
        color: "dark",
        className: "bg-gray-700 text-white dark:bg-gray-700 dark:text-white",
      },
      {
        variant: "ghost",
        color: "dark",
        className: "text-gray-800 dark:text-white",
      },
    ],
    defaultVariants: {
      variant: "light",
      color: "primary",
      size: "default",
    },
  },
);

export interface BadgeProps
  extends
    Omit<useRender.ComponentProps<"span">, "color">,
    VariantProps<typeof badgeVariants> {}

function Badge({
  className,
  variant = "light",
  color = "primary",
  size = "default",
  render,
  ...props
}: BadgeProps) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps(
      {
        className: cn(badgeVariants({ variant, color, size }), className),
      },
      props,
    ),
    render,
    state: {
      slot: "badge",
      variant,
      color,
      size,
    },
  });
}

export { Badge, badgeVariants };
