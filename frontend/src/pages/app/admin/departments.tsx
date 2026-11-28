import { DepartmentTreeSection } from "@/components/settings/department-tree-section";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { useTranslations } from "@/i18n";

/** Standalone Departments route (System Administrator only), sharing the SC-02 DepartmentTreeSection. */
export default function DepartmentsPage() {
  const t = useTranslations("admin");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageMeta title={t("departments")} description={t("departments")} />
      <PageBreadcrumb pageTitle={t("departments")} />
      <DepartmentTreeSection />
    </div>
  );
}
