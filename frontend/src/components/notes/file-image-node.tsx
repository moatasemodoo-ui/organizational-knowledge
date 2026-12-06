import { useTranslations } from "@/i18n";
import { previewFile } from "@/services/content";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useEffect, useState } from "react";

/**
 * Renders an embedded image referenced by File ID inside TipTap.
 * Fetches bytes on demand through the authorized preview endpoint so
 * no image bytes are copied into the Note and unauthorized readers see
 * only one generic unavailable placeholder without File metadata.
 */
export function FileImageNodeView({ node }: NodeViewProps) {
  const t = useTranslations("content");
  const fileId = Number(node.attrs?.fileId ?? 0);
  const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
  const accessible = node.attrs?.accessible !== false && Number.isInteger(fileId) && fileId > 0;

  const [state, setState] = useState<{ status: "loading" | "ready" | "unavailable"; src: string | null }>({
    status: accessible ? "loading" : "unavailable",
    src: null,
  });

  useEffect(() => {
    if (!accessible) {
      setState({ status: "unavailable", src: null });
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ status: "loading", src: null });

    void previewFile(fileId)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({ status: "ready", src: objectUrl });
      })
      .catch(() => {
        if (cancelled) return;
        setState({ status: "unavailable", src: null });
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, accessible]);

  if (state.status === "unavailable") {
    return (
      <NodeViewWrapper
        as="div"
        data-file-image=""
        data-file-id={fileId > 0 ? String(fileId) : undefined}
        data-accessible="false"
        contentEditable={false}
        className="my-3 flex items-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-sm text-gray-500 select-none dark:border-gray-700 dark:bg-gray-800/50 dark:text-gray-400"
      >
        <span>{t("editor.imageUnavailable")}</span>
      </NodeViewWrapper>
    );
  }

  if (state.status === "loading" || !state.src) {
    return (
      <NodeViewWrapper
        as="div"
        data-file-image=""
        data-file-id={String(fileId)}
        data-accessible="true"
        contentEditable={false}
        className="my-3 flex h-32 items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-xs text-gray-500 select-none dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-400"
      >
        <span>{t("editor.imageLoading")}</span>
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      as="div"
      data-file-image=""
      data-file-id={String(fileId)}
      data-accessible="true"
      contentEditable={false}
      className="my-3"
    >
      <img
        src={state.src}
        alt={alt}
        className="max-h-[480px] max-w-full rounded-xl border border-gray-200 object-contain dark:border-gray-700"
      />
    </NodeViewWrapper>
  );
}
