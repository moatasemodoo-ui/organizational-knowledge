/**
 * Maps only the 4 built-in system-seeded placeholder account names to the
 * active UI language when displayed in English. User-authored names stay
 * completely untouched as written.
 */
const SYSTEM_PLACEHOLDER_NAMES_EN: Record<string, string> = {
  "مدير النظام": "System Administrator",
  "مدير المعرفة": "Knowledge Manager",
  "مساهم تجريبي": "Demo Contributor",
  "مشاهد تجريبي": "Demo Viewer",
};

export function localizeSystemName(
  name: string | null | undefined,
  locale: string,
): string {
  if (!name) return "";
  if (
    locale === "en" &&
    Object.prototype.hasOwnProperty.call(SYSTEM_PLACEHOLDER_NAMES_EN, name)
  ) {
    return SYSTEM_PLACEHOLDER_NAMES_EN[name];
  }
  return name;
}
