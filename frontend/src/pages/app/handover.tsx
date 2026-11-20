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
import { LevelBadge } from "./notes";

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
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{t("handover.title")}</h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t("handover.subtitle")}</p>

      <div className="mt-5 grid gap-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900 md:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">{t("handover.pickDeparting")}</span>
          <select
            value={departingId ?? ""}
            onChange={(e) => pickDeparting(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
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
          <span className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-200">{t("handover.pickSuccessor")}</span>
          <select
            value={successorId ?? ""}
            onChange={(e) => setSuccessorId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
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

      {departingId !== null && (suggestions.data?.length ?? 0) > 0 && (
        <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <h2 className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">{t("handover.suggested")}</h2>
          <div className="flex flex-wrap gap-2">
            {suggestions.data!.map((s) => (
              <button
                key={s.user_id}
                type="button"
                onClick={() => setSuccessorId(s.user_id)}
                className={`rounded-lg border px-3 py-2 text-start text-sm ${
                  successorId === s.user_id
                    ? "border-brand-500 bg-brand-50 dark:bg-brand-900/30"
                    : "border-gray-200 hover:border-brand-400 dark:border-gray-700"
                }`}
              >
                <span className="block font-medium text-gray-800 dark:text-white">{s.full_name}</span>
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {t("handover.canReceive", { ok: s.transferable_count, total: s.transferable_count + s.blocked_count })}
                  {s.same_department && <> · {t("handover.sameDepartment")}</>}
                  <> · {s.department_name}</>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">{error}</div>
      )}

      {result && (
        <div className="mt-4 rounded-xl border border-green-300 bg-green-50 p-4 dark:border-green-800 dark:bg-green-900/20">
          <h2 className="font-medium text-gray-800 dark:text-gray-100">{t("handover.resultTitle")}</h2>
          <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">
            {t("handover.transferredCount", { count: result.transferred.length })}
          </p>
          {result.blocked.length > 0 && (
            <>
              <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">
                {t("handover.blockedCount", { count: result.blocked.length })}
              </p>
              <ul className="mt-1 list-inside list-disc text-sm text-red-700 dark:text-red-300">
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
        <div className="mt-5">
          <h2 className="mb-2 font-medium text-gray-800 dark:text-white">{t("handover.itemsTitle")}</h2>
          {itemsQuery.isLoading && <p className="text-gray-500">…</p>}
          {itemsQuery.data && items.length === 0 && (
            <p className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-gray-500 dark:border-gray-700">
              {t("handover.noItems")}
            </p>
          )}
          {successorId === null && items.length > 0 && (
            <p className="mb-2 text-sm text-gray-500 dark:text-gray-400">{t("handover.selectBoth")}</p>
          )}
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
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
          </ul>

          {items.length > 0 && (
            <button
              type="button"
              disabled={successorId === null || execute.isPending || plan === null}
              onClick={doExecute}
              className="mt-4 rounded-lg bg-brand-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {execute.isPending ? t("handover.executing") : t("handover.execute")}
            </button>
          )}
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
    <li className="flex flex-wrap items-center gap-3 p-4">
      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-gray-800 dark:text-gray-200">
        {t(`myTasks.itemTypes.${item.item_type}`)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-gray-800 dark:text-white">{item.title}</p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {item.department_name}
          {item.item_type === "file" && folderPath ? <> · {folderPath}</> : null}
        </p>
        {planEntry && !planEntry.ok && (
          <p className="mt-0.5 text-xs text-red-600 dark:text-red-400">{planEntry.reason}</p>
        )}
      </div>
      {item.confidentiality_level ? (
        <LevelBadge level={item.confidentiality_level} />
      ) : (
        <span className="text-xs text-gray-400">{t("handover.levelNone")}</span>
      )}
      {planEntry &&
        (planEntry.ok ? (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/40 dark:text-green-300">
            {t("handover.willTransfer")}
          </span>
        ) : (
          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800 dark:bg-red-900/40 dark:text-red-300">
            {t("handover.blocked")}
          </span>
        ))}
      <label className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
        {t("handover.perItemSuccessor")}
        <select
          value={successorId ?? ""}
          onChange={(e) => onSuccessorChange(Number(e.target.value))}
          className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        >
          <option value="">—</option>
          {options.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
            </option>
          ))}
        </select>
      </label>
    </li>
  );
}
