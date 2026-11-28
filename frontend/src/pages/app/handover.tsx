import { useAuth } from "@/contexts/auth-context";
import {
  useExecuteHandover,
  useHandoverDirectory,
  useHandoverItems,
  useHandoverSuggestions,
  useKeepTemporarily,
  usePreviewHandover,
  useRequestClearanceUpgrade,
  useTemporaryCustody,
} from "@/hooks/use-workflow";
import { useTranslations } from "@/i18n";
import {
  workflowError,
  type HandoverBlockedEntry,
  type HandoverClearanceRequest,
  type HandoverItem,
  type HandoverOverride,
  type HandoverPlan,
} from "@/services/workflow";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import {
  ComponentCard,
  primaryBtnClass,
  secondaryBtnClass,
  tableScrollClass,
  tableWrapClass,
  tbodyClass,
  tdClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { LevelBadge } from "./notes";

const fieldCls =
  "h-11 w-full rounded-xl border border-gray-300 bg-white ps-3.5 pe-8 text-sm shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const labelCls = "mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400";

/**
 * Module 5 — Handover (Knowledge Manager / Admin): pick the departing
 * employee, pick a successor, adjust per-item recipients, inspect green/red
 * per-item preview, and resolve blocked items with all 3 KH-03.4 options:
 * (a) choose another successor, (b) request clearance upgrade, or
 * (c) keep with Knowledge Manager temporarily (KH-03.5 custody list).
 */
export default function HandoverPage() {
  const t = useTranslations("workflow");
  const { user: currentUser } = useAuth();
  const [searchParams] = useSearchParams();
  const directory = useHandoverDirectory();
  const custodyQuery = useTemporaryCustody();

  const [departingId, setDepartingId] = useState<number | null>(() => {
    const v = searchParams.get("from_user_id");
    return v ? Number(v) : null;
  });
  const [successorId, setSuccessorId] = useState<number | null>(null);
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [plan, setPlan] = useState<HandoverPlan | null>(null);
  const [result, setResult] = useState<HandoverPlan | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const itemsQuery = useHandoverItems(departingId);
  const suggestions = useHandoverSuggestions(departingId);
  const preview = usePreviewHandover();
  const execute = useExecuteHandover();
  const requestUpgrade = useRequestClearanceUpgrade();
  const keepTemp = useKeepTemporarily();

  const items = useMemo(() => itemsQuery.data?.items ?? [], [itemsQuery.data]);
  const clearanceRequestsMap = useMemo(() => {
    const map = new Map<string, HandoverClearanceRequest>();
    (itemsQuery.data?.clearance_requests ?? []).forEach((r) => {
      map.set(`${r.item_type}:${r.item_id}:${r.successor_id}`, r);
    });
    return map;
  }, [itemsQuery.data]);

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
    const map = new Map<string, { ok: boolean; blocked?: HandoverBlockedEntry }>();
    plan?.transferred.forEach((e) => map.set(`${e.item_type}:${e.item_id}`, { ok: true }));
    plan?.blocked.forEach((e) => map.set(`${e.item_type}:${e.item_id}`, { ok: false, blocked: e }));
    return map;
  }, [plan]);

  const pickDeparting = (id: number | null) => {
    setDepartingId(id);
    setOverrides({});
    setResult(null);
    setNotice(null);
    setError(null);
  };

  const doExecute = () => {
    if (departingId === null || successorId === null) return;
    setError(null);
    setNotice(null);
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

  const handleRequestUpgrade = (entry: HandoverBlockedEntry) => {
    if (departingId === null) return;
    setError(null);
    setNotice(null);
    requestUpgrade.mutate(
      {
        from_user_id: departingId,
        successor_id: entry.successor_id,
        item_type: entry.item_type,
        item_id: entry.item_id,
      },
      {
        onSuccess: () => setNotice(t("handover.upgradeSent")),
        onError: (e) => setError(workflowError(e).message),
      },
    );
  };

  const handleKeepTemporarily = (blockedItems: { item_type: HandoverItem["item_type"]; item_id: number }[]) => {
    if (departingId === null || blockedItems.length === 0) return;
    setError(null);
    setNotice(null);
    keepTemp.mutate(
      { from_user_id: departingId, items: blockedItems },
      {
        onSuccess: (res) => {
          if (res.transferred.length > 0) {
            setNotice(t("handover.keptSuccess"));
          } else if (res.blocked.length > 0) {
            setError(res.blocked[0].reason);
          }
        },
        onError: (e) => setError(workflowError(e).message),
      },
    );
  };

  const users = directory.data ?? [];
  const userOptions = (excludeId: number | null) => users.filter((u) => u.id !== excludeId);
  const custodyItems = custodyQuery.data ?? [];

  return (
    <div>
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

      {notice && (
        <div className="mt-6 rounded-xl bg-success-50 p-4 text-sm font-medium text-success-700 dark:bg-success-950/30 dark:text-success-400">
          {notice}
        </div>
      )}
      {error && (
        <div className="mt-6 rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 dark:bg-error-950/30 dark:text-error-400">
          {error}
        </div>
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
              <p className="mb-3 text-sm text-gray-500 dark:text-gray-400">{t("handover.selectBoth")}</p>
            )}
            {items.length > 0 && (
              <div className={`${tableWrapClass} !rounded-xl`}>
                <div className={tableScrollClass}>
                  <table className="w-full">
                    <tbody className={tbodyClass}>
                      {items.map((item) => {
                        const effSuccessor = overrides[`${item.item_type}:${item.item_id}`] ?? successorId;
                        const clearanceReq = effSuccessor
                          ? clearanceRequestsMap.get(`${item.item_type}:${item.item_id}:${effSuccessor}`)
                          : undefined;
                        return (
                          <HandoverItemRow
                            key={`${item.item_type}:${item.item_id}`}
                            item={item}
                            planEntry={planByKey.get(`${item.item_type}:${item.item_id}`)}
                            clearanceReq={clearanceReq}
                            successorId={effSuccessor}
                            options={userOptions(departingId)}
                            onSuccessorChange={(id) =>
                              setOverrides((prev) => ({ ...prev, [`${item.item_type}:${item.item_id}`]: id }))
                            }
                            onRequestUpgrade={handleRequestUpgrade}
                            onKeepTemporarily={() =>
                              handleKeepTemporarily([{ item_type: item.item_type, item_id: item.item_id }])
                            }
                            busy={requestUpgrade.isPending || keepTemp.isPending}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {items.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={successorId === null || execute.isPending || plan === null}
                  onClick={doExecute}
                  className={`${primaryBtnClass} h-11 rounded-xl px-5 text-sm`}
                >
                  {execute.isPending ? t("handover.executing") : t("handover.execute")}
                </button>
                {plan && plan.blocked.length > 0 && (
                  <button
                    type="button"
                    disabled={keepTemp.isPending}
                    onClick={() =>
                      handleKeepTemporarily(
                        plan.blocked.map((b) => ({ item_type: b.item_type, item_id: b.item_id })),
                      )
                    }
                    className={`${secondaryBtnClass} h-11 rounded-xl px-4 text-sm`}
                  >
                    {t("handover.keepTemporarily")} ({plan.blocked.length})
                  </button>
                )}
              </div>
            )}
          </ComponentCard>
        </div>
      )}

      {/* KH-03.5: Items kept temporarily with the Knowledge Manager */}
      {custodyItems.length > 0 && (
        <div className="mt-6">
          <ComponentCard
            title={`${t("handover.temporaryCustodyTitle")} (${custodyItems.length})`}
            desc={t("handover.temporaryCustodyHint")}
          >
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {custodyItems.map((item) => (
                <div key={`${item.item_type}:${item.item_id}`} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-theme-xs font-medium text-gray-600 dark:bg-white/5 dark:text-white/80">
                    {t(`myTasks.itemTypes.${item.item_type}`)}
                  </span>
                  <span className="min-w-0 flex-1 font-medium text-gray-800 dark:text-white">{item.title}</span>
                  <span className="text-xs text-gray-500">{item.department_name}</span>
                  {item.confidentiality_level && <LevelBadge level={item.confidentiality_level} />}
                </div>
              ))}
            </div>
            {currentUser && departingId !== currentUser.id && (
              <button
                type="button"
                onClick={() => pickDeparting(currentUser.id)}
                className={`${secondaryBtnClass} mt-4 h-10 rounded-xl px-4 text-sm`}
              >
                {t("handover.custodyTransfer")}
              </button>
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
  clearanceReq,
  successorId,
  options,
  onSuccessorChange,
  onRequestUpgrade,
  onKeepTemporarily,
  busy,
}: {
  item: HandoverItem;
  planEntry?: { ok: boolean; blocked?: HandoverBlockedEntry };
  clearanceReq?: HandoverClearanceRequest;
  successorId: number | null;
  options: { id: number; full_name: string; username: string }[];
  onSuccessorChange: (id: number) => void;
  onRequestUpgrade: (entry: HandoverBlockedEntry) => void;
  onKeepTemporarily: () => void;
  busy: boolean;
}) {
  const t = useTranslations("workflow");
  const folderPath = typeof item.meta?.folder_path === "string" ? item.meta.folder_path : null;
  const blocked = planEntry?.blocked;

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
            {blocked && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <p className="text-xs font-medium text-error-600 dark:text-error-500">{blocked.reason}</p>
                {blocked.reason_code === "clearance" && (
                  <>
                    {clearanceReq?.status === "pending" ? (
                      <span className="inline-flex items-center rounded-full bg-warning-50 px-2.5 py-0.5 text-theme-xs font-medium text-warning-700 dark:bg-warning-500/15 dark:text-orange-400">
                        {t("handover.upgradePending")}
                      </span>
                    ) : clearanceReq?.status === "approved" ? (
                      <span className="inline-flex items-center rounded-full bg-success-50 px-2.5 py-0.5 text-theme-xs font-medium text-success-600 dark:bg-success-500/15 dark:text-success-500">
                        {t("handover.upgradeApprovedReady")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRequestUpgrade(blocked)}
                        className={`${secondaryBtnClass} h-8 rounded-lg px-2.5 text-xs`}
                      >
                        {t("handover.requestUpgrade")}
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={onKeepTemporarily}
                  className={`${secondaryBtnClass} h-8 rounded-lg px-2.5 text-xs`}
                >
                  {t("handover.keepTemporarily")}
                </button>
              </div>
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
              className="h-10 rounded-lg border border-gray-300 bg-white ps-2.5 pe-8 text-xs shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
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
