import {
  useExecuteHandover,
  useHandoverDirectory,
  useHandoverItems,
  useHandoverSuggestions,
  usePreviewHandover,
} from "@/hooks/use-workflow";
import { useTranslations } from "@/i18n";
import {
  workflowError,
  type HandoverItem,
  type HandoverOverride,
  type HandoverPlan,
} from "@/services/workflow";
import { useEffect, useMemo, useState } from "react";
import {
  ComponentCard,
  primaryBtnClass,
  tableScrollClass,
  tableWrapClass,
  tbodyClass,
  tdClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { LevelBadge } from "./notes";

const fieldCls =
  "h-11 w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const labelCls = "mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400";

/**
 * Module 5 — Handover (Knowledge Manager / Admin): pick the departing
 * employee, pick a successor for everything ("تعيين الكل"), adjust
 * single items if needed, see the green/red preview (an item moves
 * only when its recipient is authorized for it), then execute.
 */
export default function HandoverPage() {
  const t = useTranslations("workflow");
  const directory = useHandoverDirectory();

  const [departingId, setDepartingId] = useState<number | null>(null);
  const [successorId, setSuccessorId] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [plan, setPlan] = useState<HandoverPlan | null>(null);
  const [result, setResult] = useState<HandoverPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  const itemsQuery = useHandoverItems(departingId);
  const suggestions = useHandoverSuggestions(departingId);
  const preview = usePreviewHandover();
  const execute = useExecuteHandover();

  const items = useMemo(() => itemsQuery.data?.items ?? [], [itemsQuery.data]);
  const overrideList: HandoverOverride[] = useMemo(
    () =>
      Object.entries(overrides).map(([key, successor]) => {
        const [item_type, item_id] = key.split(":");
        return {
          item_type: item_type as HandoverOverride["item_type"],
          item_id: Number(item_id),
          successor_id: successor,
        };
      }),
    [overrides],
  );

  // Live dry-run: what the preview shows is exactly what execute does.
  useEffect(() => {
    if (departingId === null || successorId === null) {
      setPlan(null);
      return;
    }
    let cancelled = false;
    preview
      .mutateAsync({ from_user_id: departingId, successor_id: successorId, overrides: overrideList })
      .then((p) => {
        if (!cancelled) setPlan(p);
      })
      .catch((e) => {
        if (!cancelled) setError(workflowError(e).message);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [departingId, successorId, JSON.stringify(overrideList), items.length]);

  const planByKey = useMemo(() => {
    const map = new Map<string, { ok: boolean; reason?: string }>();
    plan?.transferred.forEach((e) => map.set(`${e.item_type}:${e.item_id}`, { ok: true }));
    plan?.blocked.forEach((e) => map.set(`${e.item_type}:${e.item_id}`, { ok: false, reason: e.reason }));
    return map;
  }, [plan]);

  const pickDeparting = (id: number | null) => {
    setDepartingId(id);
    setOverrides({});
    setResult(null);
    setError(null);
  };

  const doExecute = () => {
    if (departingId === null || successorId === null) return;
    setError(null);
    execute.mutate(
      { from_user_id: departingId, successor_id: successorId, overrides: overrideList },
      {
        onSuccess: (p) => {
          setResult(p);
          setPlan(null);
          setOverrides({});
        },
        onError: (e) => setError(workflowError(e).message),
      },
    );
  };

  const users = directory.data ?? [];
  const userOptions = (excludeId: number | null) => users.filter((u) => u.id !== excludeId);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <PageBreadcrumb pageTitle={t("handover.title")} />
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{t("handover.subtitle")}</p>

      <ComponentCard>
        <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className={labelCls}>{t("handover.pickDeparting")}</span>
          <select
            value={departingId ?? ""}
            onChange={(e) => pickDeparting(e.target.value ? Number(e.target.value) : null)}
            className={fieldCls}
          >
            <option value="">—</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({u.username}) — {u.department_name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelCls}>{t("handover.pickSuccessor")}</span>
          <select
            value={successorId ?? ""}
            onChange={(e) => setSuccessorId(e.target.value ? Number(e.target.value) : null)}
            className={fieldCls}
          >
            <option value="">—</option>
            {userOptions(departingId).map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name} ({u.username}) — {u.department_name}
              </option>
            ))}
          </select>
        </label>
        </div>
      </ComponentCard>

      {departingId !== null && (suggestions.data?.length ?? 0) > 0 && (
        <div className="mt-6">
          <ComponentCard title={t("handover.suggested")}>
            <div className="flex flex-wrap gap-3">
              {suggestions.data!.map((s) => (
                <button
                  key={s.user_id}
                  type="button"
                  onClick={() => setSuccessorId(s.user_id)}
                  className={`rounded-2xl border p-4 text-start shadow-xs transition ${
                    successorId === s.user_id
                      ? "border-brand-500 bg-brand-50 dark:border-brand-500 dark:bg-brand-950/30"
                      : "border-gray-200 bg-white hover:border-brand-400 dark:border-gray-800 dark:bg-gray-900"
                  }`}
                >
                  <span className="block text-sm font-bold text-gray-800 dark:text-white">{s.full_name}</span>
                  <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
                    {t("handover.canReceive", { ok: s.transferable_count, total: s.transferable_count + s.blocked_count })}
                    {s.same_department && <> · {t("handover.sameDepartment")}</>}
                    <> · {s.department_name}</>
                  </span>
                </button>
              ))}
            </div>
          </ComponentCard>
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400">{error}</div>
      )}

      {result && (
        <div className="mt-6 rounded-2xl border border-success-200 bg-success-50/60 p-5 dark:border-success-900/40 dark:bg-success-950/20">
          <h2 className="text-base font-semibold text-gray-800 dark:text-gray-100">{t("handover.resultTitle")}</h2>
          <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">
            {t("handover.transferredCount", { count: result.transferred.length })}
          </p>
          {result.blocked.length > 0 && (
            <>
              <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">
                {t("handover.blockedCount", { count: result.blocked.length })}
              </p>
              <ul className="mt-1 list-inside list-disc text-sm font-medium text-error-600 dark:text-error-500">
                {result.blocked.map((b) => (
                  <li key={`${b.item_type}:${b.item_id}`}>
                    {b.title} — {b.reason}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                <span className="font-medium">{t("handover.solutionsTitle")}</span> {t("handover.solutions")}
              </p>
            </>
          )}
        </div>
      )}

      {departingId !== null && (
        <div className="mt-6">
          <ComponentCard title={t("handover.itemsTitle")}>
            {itemsQuery.isLoading && <p className="py-6 text-center text-xs text-gray-400">…</p>}
            {itemsQuery.data && items.length === 0 && (
              <p className="py-6 text-center text-xs text-gray-400">{t("handover.noItems")}</p>
            )}
            {successorId === null && items.length > 0 && (
              <p className="text-sm text-gray-500 dark:text-gray-400">{t("handover.selectBoth")}</p>
            )}
            {items.length > 0 && (
              <div className={`${tableWrapClass} !rounded-xl`}>
                <div className={tableScrollClass}>
                  <table className="w-full">
                    <tbody className={tbodyClass}>
                      {items.map((item) => (
                        <HandoverItemRow
                          key={`${item.item_type}:${item.item_id}`}
                          item={item}
                          planEntry={planByKey.get(`${item.item_type}:${item.item_id}`)}
                          successorId={overrides[`${item.item_type}:${item.item_id}`] ?? successorId}
                          options={userOptions(departingId)}
                          onSuccessorChange={(id) =>
                            setOverrides((prev) => ({ ...prev, [`${item.item_type}:${item.item_id}`]: id }))
                          }
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {items.length > 0 && (
              <div>
                <button
                  type="button"
                  disabled={successorId === null || execute.isPending || plan === null}
                  onClick={doExecute}
                  className={`${primaryBtnClass} px-5 py-2.5`}
                >
                  {execute.isPending ? t("handover.executing") : t("handover.execute")}
                </button>
              </div>
            )}
          </ComponentCard>
        </div>
      )}
    </div>
  );
}

function HandoverItemRow({
  item,
  planEntry,
  successorId,
  options,
  onSuccessorChange,
}: {
  item: HandoverItem;
  planEntry?: { ok: boolean; reason?: string };
  successorId: number | null;
  options: { id: number; full_name: string; username: string }[];
  onSuccessorChange: (id: number) => void;
}) {
  const t = useTranslations("workflow");
  const folderPath = typeof item.meta?.folder_path === "string" ? item.meta.folder_path : null;
  return (
    <tr className="transition hover:bg-gray-50/60 dark:hover:bg-white/[0.02]">
      <td className={tdClass}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-theme-xs font-medium text-gray-600 dark:bg-white/5 dark:text-white/80">
            {t(`myTasks.itemTypes.${item.item_type}`)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-gray-800 dark:text-white">{item.title}</p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {item.department_name}
              {item.item_type === "file" && folderPath ? <> · {folderPath}</> : null}
            </p>
            {planEntry && !planEntry.ok && (
              <p className="mt-0.5 text-xs font-medium text-error-600 dark:text-error-500">{planEntry.reason}</p>
            )}
          </div>
          {item.confidentiality_level ? (
            <LevelBadge level={item.confidentiality_level} />
          ) : (
            <span className="text-xs text-gray-400">{t("handover.levelNone")}</span>
          )}
          {planEntry &&
            (planEntry.ok ? (
              <span className="inline-flex items-center rounded-full bg-success-50 px-2.5 py-0.5 text-theme-xs font-medium text-success-600 dark:bg-success-500/15 dark:text-success-500">
                {t("handover.willTransfer")}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-error-50 px-2.5 py-0.5 text-theme-xs font-medium text-error-600 dark:bg-error-500/15 dark:text-error-500">
                {t("handover.blocked")}
              </span>
            ))}
          <label className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            {t("handover.perItemSuccessor")}
            <select
              value={successorId ?? ""}
              onChange={(e) => onSuccessorChange(Number(e.target.value))}
              className="h-10 rounded-lg border border-gray-300 bg-transparent px-2 text-xs shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
            >
              <option value="">—</option>
              {options.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </td>
    </tr>
  );
}
