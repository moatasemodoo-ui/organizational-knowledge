import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { useTranslations } from "@/i18n";
import { Link } from "react-router";

/** Shown when a logged-in user opens a page their role may not use. */
export default function ForbiddenPage() {
  const t = useTranslations("auth");
  return (
    <div>
      <PageMeta title={`${t("noPermissionTitle")} | منصة المعرفة التنظيمية`} description={t("noPermission")} />
      <PageBreadcrumb pageTitle={t("noPermissionTitle")} />
      {/* Prototype OtherPage / 403 composition: oversized code, then the message. */}
      <div className="rounded-2xl border border-gray-200 bg-white px-6 py-14 text-center dark:border-gray-800 dark:bg-white/[0.03]">
        <p className="text-[100px] leading-none font-bold tracking-tight text-gray-200 select-none sm:text-[140px] dark:text-white/10">
          403
        </p>
        <h2 className="mt-2 text-xl font-semibold text-gray-800 dark:text-white/90">{t("noPermissionTitle")}</h2>
        <p className="mx-auto mt-2 max-w-md text-base text-gray-500 dark:text-gray-400">{t("noPermission")}</p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600"
        >
          {t("backHome")}
        </Link>
      </div>
    </div>
  );
}
