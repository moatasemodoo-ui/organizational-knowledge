import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";

interface PlaceholderPageProps {
  /** Arabic page title, shown in the breadcrumb and the heading. */
  title: string;
  /** Plain Arabic sentence describing what will live on this page. */
  description: string;
}

/**
 * Phase 0 shell placeholder. Every app page renders this until its real
 * module is built in a later phase; the text tells the user (in plain
 * Arabic) what will live here.
 */
export default function PlaceholderPage({
  title,
  description,
}: PlaceholderPageProps) {
  return (
    <div>
      <PageMeta
        title={`${title} | منصة المعرفة التنظيمية`}
        description={description}
      />
      <PageBreadcrumb pageTitle={title} />
      <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-white/[0.03]">
        <h2 className="mb-2 text-xl font-semibold text-gray-800 dark:text-white/90">
          {title}
        </h2>
        <p className="text-base text-gray-500 dark:text-gray-400">
          {description}
        </p>
        <p className="mt-4 text-sm text-gray-400 dark:text-gray-500">
          هذه الصفحة قيد الإنشاء، وستُبنى في مرحلة لاحقة.
        </p>
      </div>
    </div>
  );
}
