import {
  emptyStateClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/shared/component-card";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { useGraph } from "@/hooks/use-discovery";
import { useLocale, useTranslations } from "@/i18n";
import {
  AspectFullscreenIcon,
  DownloadIcon,
  FolderIcon,
  MinusIcon,
  PageIcon,
  PlusIcon,
  TaskIcon,
} from "@/icons";
import { itemPath, type GraphNode, type SearchItemType } from "@/services/discovery";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Network } from "vis-network/standalone";

const NODE_STYLES: Record<
  SearchItemType,
  {
    bg: string;
    border: string;
    highlightBg: string;
    highlightBorder: string;
    text: string;
    dot: string;
    pillCls: string;
  }
> = {
  note: {
    bg: "#EEF4FF",
    border: "#465FFF",
    highlightBg: "#DCE7FF",
    highlightBorder: "#3641F5",
    text: "#1D2939",
    dot: "#465FFF",
    pillCls: "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
  },
  file: {
    bg: "#ECFDF3",
    border: "#12B76A",
    highlightBg: "#D1FADF",
    highlightBorder: "#039855",
    text: "#1D2939",
    dot: "#12B76A",
    pillCls: "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-400",
  },
  document: {
    bg: "#FFFAEB",
    border: "#F79009",
    highlightBg: "#FEF0C7",
    highlightBorder: "#DC6803",
    text: "#1D2939",
    dot: "#F79009",
    pillCls: "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-orange-400",
  },
};

const TYPES: SearchItemType[] = ["note", "file", "document"];

type ExtendedGraphNode = GraphNode & { department_name?: string | null };

/**
 * Module 8 — Knowledge Graph (KG-01..KG-04): visual node map around one
 * authorized focus item, with depth switch, zoom/fit/reset controls,
 * hover tooltips, click-to-open/refocus, and offline PNG export.
 */
export default function GraphPage() {
  const t = useTranslations("graph");
  const locale = useLocale();
  const isAr = locale === "ar";
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const focusType = searchParams.get("type") as SearchItemType | null;
  const focusId = Number(searchParams.get("id") ?? "");
  const hasFocus =
    focusType !== null && TYPES.includes(focusType) && Number.isInteger(focusId) && focusId > 0;

  const [depth, setDepth] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<{ type: SearchItemType; id: number } | null>(null);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    title: string;
    typeLabel: string;
    department?: string | null;
    type: SearchItemType;
  } | null>(null);

  const graph = useGraph(
    hasFocus ? (focusType as SearchItemType) : "note",
    hasFocus ? focusId : 0,
    depth,
    hasFocus,
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const networkRef = useRef<Network | null>(null);
  const focusKey = hasFocus ? `${focusType}:${focusId}` : "";

  const nodeMap = useMemo(() => {
    const map = new Map<string, ExtendedGraphNode>();
    (graph.data?.nodes ?? []).forEach((n) => map.set(n.id, n as ExtendedGraphNode));
    return map;
  }, [graph.data]);

  const graphData = useMemo(() => {
    if (!graph.data) return null;
    return {
      nodes: graph.data.nodes.map((node) => {
        const ext = node as ExtendedGraphNode;
        const isFocus = node.id === focusKey;
        const style = NODE_STYLES[node.type];
        const typeName = t(`types.${node.type}`);
        const truncatedLabel =
          node.title.length > 34 ? `${node.title.slice(0, 32)}…` : node.title;
        return {
          id: node.id,
          label: `${truncatedLabel}\n(${typeName})`,
          shape: "box" as const,
          borderWidth: isFocus ? 3 : 2,
          borderWidthSelected: 3,
          margin: { top: 12, bottom: 12, left: 16, right: 16 },
          shapeProperties: { borderRadius: 12 },
          color: {
            background: style.bg,
            border: style.border,
            highlight: {
              background: style.highlightBg,
              border: style.highlightBorder,
            },
            hover: {
              background: style.highlightBg,
              border: style.highlightBorder,
            },
          },
          shadow: {
            enabled: true,
            color: "rgba(16, 24, 40, 0.10)",
            size: 10,
            x: 0,
            y: 3,
          },
          font: {
            color: style.text,
            size: isFocus ? 15 : 14,
            face: 'Inter, "IBM Plex Sans Arabic", system-ui, sans-serif',
            multi: "md" as const,
            bold: isFocus ? { color: style.text } : undefined,
          },
          title: ext.department_name
            ? `${typeName}: ${node.title} (${ext.department_name})`
            : `${typeName}: ${node.title}`,
        };
      }),
      edges: graph.data.edges.map((edge, i) => ({
        id: `e${i}`,
        from: edge.source,
        to: edge.target,
        label: t(`kinds.${edge.kind}`),
        width: 2,
        hoverWidth: 3,
        arrows: {
          to: { enabled: true, scaleFactor: 0.7 },
        },
        smooth: { enabled: true, type: "cubicBezier", roundness: 0.35 },
        font: {
          size: 11,
          color: "#475467",
          face: 'Inter, "IBM Plex Sans Arabic", system-ui, sans-serif',
          background: "#ffffff",
          strokeWidth: 0,
          align: "middle",
        },
        color: {
          color: "#98A2B3",
          highlight: "#465FFF",
          hover: "#465FFF",
        },
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph.data, focusKey, locale]);

  useEffect(() => {
    if (!containerRef.current || !graphData) return;

    const network = new Network(
      containerRef.current,
      { nodes: graphData.nodes, edges: graphData.edges },
      {
        autoResize: true,
        physics: {
          enabled: true,
          barnesHut: {
            gravitationalConstant: -4800,
            centralGravity: 0.28,
            springLength: 190,
            springConstant: 0.04,
            avoidOverlap: 0.9,
          },
          stabilization: { iterations: 180, fit: true },
        },
        interaction: {
          hover: true,
          dragNodes: true,
          dragView: true,
          zoomView: true,
          tooltipDelay: 120,
        },
        layout: { improvedLayout: true },
      },
    );

    networkRef.current = network;

    network.once("stabilized", () => {
      network.fit({ animation: false });
      network.setOptions({ physics: false });
    });

    network.on("hoverNode", (params) => {
      const nodeId = String(params.node);
      const info = nodeMap.get(nodeId);
      if (!info) return;
      setTooltip({
        x: params.pointer.DOM.x,
        y: params.pointer.DOM.y,
        title: info.title,
        typeLabel: t(`types.${info.type}`),
        department: info.department_name,
        type: info.type,
      });
    });

    network.on("blurNode", () => setTooltip(null));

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
      }
    });

    network.on("doubleClick", (params) => {
      const nodeId = params.nodes?.[0] as string | undefined;
      if (!nodeId) return;
      const [type, rawId] = nodeId.split(":");
      const id = Number(rawId);
      if (type && id) {
        void navigate(itemPath(type as SearchItemType, id));
      }
    });

    return () => {
      networkRef.current = null;
      network.destroy();
    };
  }, [graphData, nodeMap, navigate, t]);

  const handleZoom = (factor: number) => {
    const net = networkRef.current;
    if (!net) return;
    const scale = net.getScale();
    net.moveTo({
      scale: Math.min(2.5, Math.max(0.3, scale * factor)),
      animation: { duration: 180, easingFunction: "easeInOutQuad" },
    });
  };

  const handleFit = () => {
    networkRef.current?.fit({ animation: { duration: 220, easingFunction: "easeInOutQuad" } });
  };

  const handleReset = () => {
    setSelected(null);
    setTooltip(null);
    networkRef.current?.fit({ animation: { duration: 220, easingFunction: "easeInOutQuad" } });
  };

  const handleExportPng = () => {
    const sourceCanvas = containerRef.current?.querySelector("canvas");
    if (!sourceCanvas || sourceCanvas.width === 0 || sourceCanvas.height === 0) return;
    const out = document.createElement("canvas");
    out.width = sourceCanvas.width;
    out.height = sourceCanvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    const isDark = document.documentElement.classList.contains("dark");
    ctx.fillStyle = isDark ? "#101828" : "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(sourceCanvas, 0, 0);
    const a = document.createElement("a");
    a.href = out.toDataURL("image/png");
    a.download = `knowledge-graph-${focusType ?? "map"}-${focusId || "view"}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const uiText = {
    zoomIn: isAr ? "تكبير" : "Zoom in",
    zoomOut: isAr ? "تصغير" : "Zoom out",
    fit: isAr ? "ملاءمة" : "Fit",
    reset: isAr ? "إعادة تعيين" : "Reset",
    exportPng: isAr ? "تصدير PNG" : "Export PNG",
    refocus: isAr ? "توسيط هذا العنصر" : "Centre on item",
    deptLabel: isAr ? "القسم" : "Department",
    controlsHint: isAr
      ? "اسحب للتحريك · مرّر للتكبير · انقر لاختيار عنصر · انقر مرتين لفتحه"
      : "Drag to pan · Scroll to zoom · Click to select · Double-click to open",
  };

  const legendIcons: Record<SearchItemType, React.ReactNode> = {
    note: <PageIcon className="size-3.5" />,
    file: <FolderIcon className="size-3.5" />,
    document: <TaskIcon className="size-3.5" />,
  };

  return (
    <div>
      <PageBreadcrumb pageTitle={t("title")} />
      <p className="mb-5 text-sm text-gray-500 dark:text-gray-400">{t("subtitle")}</p>

      {!hasFocus && <div className={emptyStateClass}>{t("focusMissing")}</div>}

      {hasFocus && graph.isError && <div className={emptyStateClass}>{t("notAvailable")}</div>}

      {hasFocus && !graph.isError && (
        <>
          {/* Prototype-style control & legend card */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
                <span className="px-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                  {t("depth")}:
                </span>
                {([1, 2] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDepth(d)}
                    className={`h-8 rounded-lg px-3 text-xs font-semibold transition ${
                      depth === d
                        ? "bg-brand-500 text-white shadow-xs"
                        : "text-gray-600 hover:bg-white hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700"
                    }`}
                  >
                    {d === 1 ? t("depth1") : t("depth2")}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {TYPES.map((type) => (
                  <span
                    key={type}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ${NODE_STYLES[type].pillCls}`}
                  >
                    {legendIcons[type]}
                    <span>{t(`types.${type}`)}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleZoom(0.8)}
                aria-label={uiText.zoomOut}
                title={uiText.zoomOut}
                className={`${secondaryBtnClass} h-10 px-2.5`}
              >
                <MinusIcon className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoom(1.25)}
                aria-label={uiText.zoomIn}
                title={uiText.zoomIn}
                className={`${secondaryBtnClass} h-10 px-2.5`}
              >
                <PlusIcon className="size-4" />
              </button>
              <button
                type="button"
                onClick={handleFit}
                className={`${secondaryBtnClass} h-10 px-3`}
              >
                <AspectFullscreenIcon className="size-4" />
                <span>{uiText.fit}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className={`${secondaryBtnClass} h-10 px-3`}
              >
                <span>{uiText.reset}</span>
              </button>
              <button
                type="button"
                onClick={handleExportPng}
                disabled={!graph.data}
                className={`${secondaryBtnClass} h-10 px-3.5`}
              >
                <DownloadIcon className="size-4" />
                <span>{uiText.exportPng}</span>
              </button>

              {selected && (
                <>
                  {`${selected.type}:${selected.id}` !== focusKey && (
                    <button
                      type="button"
                      onClick={() => void navigate(`/graph?type=${selected.type}&id=${selected.id}`)}
                      className={`${secondaryBtnClass} h-10 px-3`}
                    >
                      {uiText.refocus}
                    </button>
                  )}
                  <Link
                    to={itemPath(selected.type, selected.id)}
                    className={`${primaryBtnClass} h-10 px-4`}
                  >
                    {t("open")}
                  </Link>
                </>
              )}
            </div>
          </div>

          <p className="mb-2.5 text-xs text-gray-500 dark:text-gray-400">
            {t("refocusHint")} · {uiText.controlsHint}
          </p>

          {graph.data?.truncated && (
            <div className="mb-3 rounded-xl border border-warning-200 bg-warning-50/60 p-4 text-sm font-medium text-warning-700 dark:border-warning-900/40 dark:bg-warning-950/20 dark:text-warning-500">
              {t("truncated")}
            </div>
          )}

          <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900">
            <div ref={containerRef} className="h-[560px] w-full" />
            {tooltip && (
              <div
                style={{
                  left: Math.max(12, Math.min(tooltip.x + 14, 920)),
                  top: Math.max(12, tooltip.y + 14),
                }}
                className="pointer-events-none absolute z-20 max-w-xs rounded-xl border border-gray-200 bg-white/95 px-3.5 py-2.5 text-xs shadow-theme-md backdrop-blur-xs dark:border-gray-700 dark:bg-gray-900/95"
              >
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${NODE_STYLES[tooltip.type].pillCls}`}
                >
                  {tooltip.typeLabel}
                </span>
                <p className="mt-1 font-semibold text-gray-900 dark:text-white">{tooltip.title}</p>
                {tooltip.department && (
                  <p className="mt-0.5 text-gray-500 dark:text-gray-400">
                    {uiText.deptLabel}: {tooltip.department}
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
