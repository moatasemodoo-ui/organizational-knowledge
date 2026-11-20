import { useGraph } from "@/hooks/use-discovery";
import { useTranslations } from "@/i18n";
import { itemPath, type SearchItemType } from "@/services/discovery";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Network } from "vis-network/standalone";

const NODE_COLORS: Record<SearchItemType, string> = {
  note: "#465FFF",
  file: "#12B76A",
  document: "#F79009",
};

const TYPES: SearchItemType[] = ["note", "file", "document"];

/**
 * Module 8 — the knowledge graph around one focus item, built on
 * demand by the server (links, promoted documents, shared project,
 * shared tag). Only items the user may open ever arrive here. Clicking
 * a node refocuses the map on it.
 */
export default function GraphPage() {
  const t = useTranslations("graph");
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const focusType = searchParams.get("type") as SearchItemType | null;
  const focusId = Number(searchParams.get("id") ?? "");
  const hasFocus =
    focusType !== null && TYPES.includes(focusType) && Number.isInteger(focusId) && focusId > 0;

  const [depth, setDepth] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<{ type: SearchItemType; id: number } | null>(null);

  const graph = useGraph(
    hasFocus ? (focusType as SearchItemType) : "note",
    hasFocus ? focusId : 0,
    depth,
    hasFocus,
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const focusKey = hasFocus ? `${focusType}:${focusId}` : "";

  const graphData = useMemo(() => {
    if (!graph.data) return null;
    return {
      nodes: graph.data.nodes.map((node) => {
        const isFocus = node.id === focusKey;
        return {
          id: node.id,
          label: node.title,
          shape: "box" as const,
          margin: { top: 10, bottom: 10, left: 12, right: 12 },
          color: {
            background: NODE_COLORS[node.type],
            border: isFocus ? "#111827" : NODE_COLORS[node.type],
          },
          borderWidth: isFocus ? 3 : 1,
          font: { color: "#ffffff", size: 14 },
          title: `${t(`types.${node.type}`)}: ${node.title}`,
        };
      }),
      edges: graph.data.edges.map((edge, i) => ({
        id: `e${i}`,
        from: edge.source,
        to: edge.target,
        label: t(`kinds.${edge.kind}`),
        font: { size: 11, color: "#6B7280" },
        color: { color: "#9CA3AF" },
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph.data, focusKey]);

  useEffect(() => {
    if (!containerRef.current || !graphData) return;

    const network = new Network(
      containerRef.current,
      { nodes: graphData.nodes, edges: graphData.edges },
      {
        physics: { stabilization: { iterations: 120 } },
        interaction: { hover: true },
        layout: { improvedLayout: true },
      },
    );

    network.on("click", (params) => {
      const nodeId = params.nodes?.[0] as string | undefined;
      if (!nodeId) {
        setSelected(null);
        return;
      }
      const [type, rawId] = nodeId.split(":");
      const id = Number(rawId);
      if (type && id) {
        setSelected({ type: type as SearchItemType, id });
        if (nodeId !== focusKey) {
          void navigate(`/graph?type=${type}&id=${id}`);
        }
      }
    });

    return () => network.destroy();
  }, [graphData, focusKey, navigate]);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <h1 className="mb-1 text-2xl font-semibold text-gray-800 dark:text-white">{t("title")}</h1>
      <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{t("subtitle")}</p>

      {!hasFocus && (
        <div className="rounded-xl border border-dashed border-gray-300 p-6 text-gray-600 dark:border-gray-700 dark:text-gray-300">
          {t("focusMissing")}
        </div>
      )}

      {hasFocus && graph.isError && (
        <div className="rounded-xl border border-dashed border-gray-300 p-6 text-gray-600 dark:border-gray-700 dark:text-gray-300">
          {t("notAvailable")}
        </div>
      )}

      {hasFocus && !graph.isError && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-600 dark:text-gray-300">{t("depth")}:</span>
            {([1, 2] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDepth(d)}
                className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                  depth === d
                    ? "bg-brand-500 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200"
                }`}
              >
                {d === 1 ? t("depth1") : t("depth2")}
              </button>
            ))}

            <span className="ms-4 flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
              {TYPES.map((type) => (
                <span key={type} className="flex items-center gap-1">
                  <span
                    className="inline-block size-3 rounded"
                    style={{ backgroundColor: NODE_COLORS[type] }}
                  />
                  {t(`types.${type}`)}
                </span>
              ))}
            </span>

            {selected && (
              <Link
                to={itemPath(selected.type, selected.id)}
                className="ms-auto rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-600"
              >
                {t("open")}
              </Link>
            )}
          </div>

          <p className="mb-2 text-xs text-gray-400">{t("refocusHint")}</p>

          {graph.data?.truncated && (
            <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              {t("truncated")}
            </div>
          )}

          <div
            ref={containerRef}
            className="h-[560px] w-full rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
          />
        </>
      )}
    </div>
  );
}
