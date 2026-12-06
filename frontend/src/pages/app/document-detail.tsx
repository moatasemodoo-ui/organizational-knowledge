import { secondaryBtnClass } from "@/components/shared/component-card";
import { useAuth } from "@/contexts/auth-context";
import {
  useApproveDocument,
  useArchiveDocument,
  useClaimDocument,
  useDocument,
  useNewVersion,
  useRejectDocument,
  useReturnToQueue,
  useSubmitDocument,
  useUpdateDocument,
} from "@/hooks/use-workflow";
import { ArrowLeftIcon } from "@/icons";
import { useLocale, useTranslations } from "@/i18n";
import { localizeSystemName } from "@/lib/localize-system-text";
import { editorExtensions } from "@/lib/tiptap";
import type { TipTapDoc } from "@/lib/format-assistant";
import { workflowError, type DocumentDetail } from "@/services/workflow";
import { EditorContent, useEditor } from "@tiptap/react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { StatusBadge } from "./documents";
import { LevelBadge } from "./notes";

const BANNER_STYLES: Record<string, string> = {
  draft: "border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-white/[0.03]",
  in_review: "border-warning-200 bg-warning-50/60 dark:border-warning-900/40 dark:bg-warning-950/20",
  approved: "border-success-200 bg-success-50/60 dark:border-success-900/40 dark:bg-success-950/20",
  archived: "border-blue-light-200 bg-blue-light-50/60 dark:border-blue-light-900/40 dark:bg-blue-light-950/20",
};

/** Prototype action-button language for the lifecycle actions. */
const primaryBtn =
  "inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-600 disabled:opacity-50";
const successBtn =
  "inline-flex items-center gap-1.5 rounded-xl bg-success-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-success-700 disabled:opacity-50";
const dangerBtn =
  "inline-flex items-center gap-1.5 rounded-xl bg-error-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-error-700 disabled:opacity-50";
const dangerOutlineBtn =
  "inline-flex items-center gap-1.5 rounded-xl border border-error-300 bg-white px-4 py-2 text-xs font-semibold text-error-600 shadow-xs transition hover:bg-error-50 dark:border-error-800 dark:bg-gray-900 dark:text-error-500 dark:hover:bg-error-950/30";
const secondaryBtn =
  "inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-600 shadow-xs transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800";

/**
 * Module 6 — one official document: the plain-language status banner
 * (what state, what happens next, who acts), the version lineage, the
 * content (editable only while it is a draft I manage), and the
 * lifecycle actions my role + the state allow.
 */
export default function DocumentDetailPage() {
  const { id } = useParams();
  const documentId = Number(id);
  const t = useTranslations("workflow");
  const document = useDocument(Number.isNaN(documentId) ? null : documentId);

  if (document.isLoading) {
    return <div className="mx-auto max-w-3xl p-6 text-gray-500">…</div>;
  }
  if (document.isError || !document.data) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="rounded-2xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
          {t("detail.notAvailable")}
        </p>
        <Link to="/documents" className={`${secondaryBtnClass} mt-4 h-10 rounded-xl px-3.5 text-sm`}>
          <ArrowLeftIcon className="size-4 rtl:rotate-180" />
          <span>{t("detail.backToList")}</span>
        </Link>
      </div>
    );
  }
  return <Detail key={document.data.id + document.data.status} doc={document.data} />;
}

function Detail({ doc }: { doc: DocumentDetail }) {
  const t = useTranslations("workflow");
  const tGraph = useTranslations("graph");
  const locale = useLocale();
  const { user } = useAuth();
  const navigate = useNavigate();

  const updateDocument = useUpdateDocument(doc.id);
  const submit = useSubmitDocument();
  const claim = useClaimDocument();
  const approve = useApproveDocument();
  const reject = useRejectDocument();
  const returnToQueue = useReturnToQueue();
  const archive = useArchiveDocument();
  const newVersion = useNewVersion();

  const [title, setTitle] = useState(doc.title);
  const [error, setError] = useState<{ message: string; solutions?: string[] } | null>(null);
  const [savedNote, setSavedNote] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [confirmArchive, setConfirmArchive] = useState(false);

  const isManager = user?.role === "system_administrator" || user?.role === "knowledge_manager";
  const canManage = user !== null && (doc.author_id === user.id || isManager);
  const canReview = user?.capabilities.includes("review_approve") ?? false;
  const editable = doc.status === "draft" && canManage;

  const editor = useEditor({
    extensions: editorExtensions(),
    content: doc.content,
    editable,
    editorProps: {
      attributes: {
        class:
          "prose prose-sm sm:prose dark:prose-invert max-w-none min-h-[240px] px-4 py-4 focus:outline-none sm:px-6",
      },
    },
  });

  const fail = (e: unknown) => {
    const err = workflowError(e);
    setError({ message: err.message, solutions: err.solutions });
  };
  const act = (mutate: (args: { id: number; arg: undefined }, opts: { onError: (e: unknown) => void }) => void) => {
    setError(null);
    mutate({ id: doc.id, arg: undefined }, { onError: fail });
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link to="/documents" className={`${secondaryBtnClass} h-10 rounded-xl px-3.5 text-sm`}>
          <ArrowLeftIcon className="size-4 rtl:rotate-180" />
          <span>{t("detail.backToList")}</span>
        </Link>
        <Link
          to={`/graph?type=document&id=${doc.id}`}
          className="text-xs font-semibold text-brand-500 hover:text-brand-600"
        >
          {tGraph("title")}
        </Link>
      </div>

      {/* Document surface (prototype DocumentDetail composition). */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-wrap items-start gap-3 px-4 pt-5 sm:px-6">
          <div className="min-w-0 flex-1">
            {editable ? (
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label={t("detail.titleLabel")}
                className="w-full bg-transparent text-xl font-bold text-gray-800 placeholder:text-gray-400 focus:outline-none dark:text-white"
              />
            ) : (
              <h1 className="text-xl font-bold text-gray-800 dark:text-white">{doc.title}</h1>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              <span>{t("documents.version")} {doc.version_number}</span>
              <span>· {t("detail.author")}: {localizeSystemName(doc.author_name, locale)}</span>
              <span>· {doc.department_name}</span>
              {doc.claimed_by_name && doc.status === "in_review" && (
                <span>· {t("detail.claimedBy")}: {localizeSystemName(doc.claimed_by_name, locale)}</span>
              )}
            </div>
          </div>
          <LevelBadge level={doc.confidentiality_level} />
          <StatusBadge status={doc.status} />
        </div>

        {/* Plain-language status banner (DL-07) — computed by the server. */}
        <div className={`mx-4 mt-4 rounded-xl border p-4 sm:mx-6 ${BANNER_STYLES[doc.status]}`}>
          <p className="font-medium text-gray-800 dark:text-gray-100">{doc.status_banner.summary}</p>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            <span className="font-medium">{t("detail.nextStep")}:</span> {doc.status_banner.next_step}
          </p>
          {doc.status === "draft" && doc.rejection_reason && (
            <p className="mt-2 text-sm font-medium text-error-600 dark:text-error-500">
              {t("detail.rejectionReason")}: {doc.rejection_reason}
            </p>
          )}
        </div>

        {doc.lineage.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 px-4 sm:px-6">
          <span className="text-sm text-gray-500 dark:text-gray-400">{t("detail.lineage")}:</span>
          {doc.lineage.map((v, i) => (
            <span key={v.id} className="flex items-center gap-2">
              {i > 0 && <span className="text-gray-400">←</span>}
              {v.id === doc.id ? (
                <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-600 dark:bg-brand-950/40 dark:text-brand-300">
                  {t("documents.version")} {v.version_number} · {t(`documents.status.${v.status}`)}
                </span>
              ) : (
                <Link
                  to={`/documents/${v.id}`}
                  className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300"
                >
                  {t("documents.version")} {v.version_number} · {t(`documents.status.${v.status}`)}
                </Link>
              )}
            </span>
            ))}
          </div>
        )}

        {error && (
          <div className="mx-4 mt-4 rounded-xl bg-error-50 p-4 text-sm font-medium text-error-700 sm:mx-6 dark:bg-error-950/30 dark:text-error-400">
          <p>{error.message}</p>
          {error.solutions && (
            <ul className="mt-1 list-inside list-disc">
              {error.solutions.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            )}
          </div>
        )}

        {/* Actions — what shows depends on the state and on my role. */}
        <div className="mt-5 flex flex-wrap gap-2 px-4 sm:px-6">
        {editable && (
          <button
            type="button"
            disabled={updateDocument.isPending}
            onClick={() => {
              setError(null);
              setSavedNote(false);
              updateDocument.mutate(
                { title, content: editor?.getJSON() as TipTapDoc },
                {
                  onSuccess: () => setSavedNote(true),
                  onError: fail,
                },
              );
            }}
            className={secondaryBtn}
          >
            {t("detail.saveChanges")}
          </button>
        )}
        {doc.status === "draft" && canManage && (
          <button
            type="button"
            disabled={submit.isPending}
            onClick={() => act(submit.mutate)}
            className={primaryBtn}
          >
            {t("detail.submit")}
          </button>
        )}
        {doc.status === "in_review" && !doc.claimed_by && canReview && user?.id !== doc.author_id && (
          <button
            type="button"
            disabled={claim.isPending}
            onClick={() => act(claim.mutate)}
            className={primaryBtn}
          >
            {t("detail.claim")}
          </button>
        )}
        {doc.status === "in_review" && doc.claimed_by === user?.id && (
          <>
            <button
              type="button"
              disabled={approve.isPending}
              onClick={() => act(approve.mutate)}
              className={successBtn}
            >
              {t("detail.approve")}
            </button>
            <button
              type="button"
              onClick={() => setShowReject(true)}
              className={dangerOutlineBtn}
            >
              {t("detail.reject")}
            </button>
          </>
        )}
        {doc.status === "in_review" && doc.claimed_by && doc.claimed_by !== user?.id && isManager && (
          <button
            type="button"
            disabled={returnToQueue.isPending}
            onClick={() => act(returnToQueue.mutate)}
            className={secondaryBtn}
          >
            {t("detail.returnToQueue")}
          </button>
        )}
        {doc.status === "approved" && canManage && !doc.successor_id && (
          <button
            type="button"
            disabled={newVersion.isPending}
            onClick={() => {
              setError(null);
              newVersion.mutate(doc.id, {
                onSuccess: (created) => navigate(`/documents/${created.id}`),
                onError: fail,
              });
            }}
            className={primaryBtn}
          >
            {t("detail.newVersion")}
          </button>
        )}
        {doc.status === "approved" && isManager && (
          <button
            type="button"
            onClick={() => setConfirmArchive(true)}
            className={secondaryBtn}
          >
            {t("detail.archive")}
          </button>
        )}
          {savedNote && (
            <span className="self-center text-sm font-medium text-success-600 dark:text-success-500">
              {t("detail.saved")}
            </span>
          )}
        </div>

        {confirmArchive && (
          <div className="mx-4 mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:mx-6 dark:border-gray-800 dark:bg-white/[0.03]">
          <p className="text-sm text-gray-700 dark:text-gray-200">{t("detail.archiveConfirm")}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={archive.isPending}
              onClick={() => {
                setConfirmArchive(false);
                act(archive.mutate);
              }}
              className={dangerBtn}
            >
              {t("detail.archive")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmArchive(false)}
              className={secondaryBtn}
            >
              {t("detail.cancel")}
            </button>
            </div>
          </div>
        )}

        {showReject && (
          <div className="mx-4 mt-4 rounded-xl border border-error-200 bg-white p-4 sm:mx-6 dark:border-error-900/50 dark:bg-white/[0.03]">
            <h2 className="text-sm font-semibold text-gray-800 dark:text-white">{t("detail.rejectTitle")}</h2>
            <label className="mt-3 block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">{t("detail.rejectReasonLabel")}</span>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm shadow-theme-xs focus:border-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/10 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
              />
            </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={reject.isPending || !rejectReason.trim()}
              onClick={() => {
                setError(null);
                reject.mutate(
                  { id: doc.id, arg: rejectReason.trim() },
                  {
                    onSuccess: () => setShowReject(false),
                    onError: fail,
                  },
                );
              }}
              className={dangerBtn}
            >
              {t("detail.rejectConfirm")}
            </button>
            <button
              type="button"
              onClick={() => setShowReject(false)}
              className={secondaryBtn}
            >
              {t("detail.cancel")}
            </button>
            </div>
          </div>
        )}

        <h2 className="mt-6 px-4 text-xs font-medium text-gray-500 sm:px-6 dark:text-gray-400">
          {t("detail.content")} — {editable ? t("detail.editHint") : t("detail.readOnlyHint")}
        </h2>
        <div className="mt-3 border-t border-gray-100 dark:border-gray-800">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
