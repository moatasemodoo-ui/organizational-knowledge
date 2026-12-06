import { formInputClass, formLabelClass } from "@/components/shared/component-card";
import { useTranslations } from "@/i18n";

export function isValidReason(value: string): boolean {
  return value.trim().length > 0 && value.length <= 500;
}

export function ReasonField({
  label,
  value,
  onChange,
  placeholder,
  id,
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  id?: string;
}) {
  const t = useTranslations("platform");

  return (
    <div className="block">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className={formLabelClass + " mb-0"}>
          {label ?? t("settings.reasonLabel")}
        </label>
        <span
          className={`text-xs font-medium ${
            value.length > 500
              ? "text-error-600 dark:text-error-400"
              : "text-gray-400 dark:text-gray-500"
          }`}
        >
          {t("settings.charCount", { count: value.length })}
        </span>
      </div>
      <input
        id={id}
        type="text"
        maxLength={500}
        className={formInputClass}
        value={value}
        placeholder={placeholder ?? t("settings.reasonPlaceholder")}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
