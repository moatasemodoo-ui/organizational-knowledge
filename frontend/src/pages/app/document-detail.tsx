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
import { useTranslations } from "@/i18n";
import { editorExtensions } from "@/lib/tiptap";
import type { TipTapDoc } from "@/lib/format-assistant";
import { workflowError, type DocumentDetail } from "@/services/workflow";
import { EditorContent, useEditor } from "@tiptap/react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { StatusBadge } from "./documents";
import { LevelBadge } from "./notes";

const BANNER_STYLES: Record<string, string> = {
  draft: "border-gray-300 bg-gray-50 dark:border-gray-700 dark:bg-gray-800/60",
  in_review: "border-orange-300 bg-orange-50 dark:border-orange-800 dark:bg-orange-900/20",
  approved: "border-green-300 bg-green-50 dark:border-green-800 dark:bg-green-900/20",
  archived: "border-blue-300 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/20",
};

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
        <p className="rounded-lg bg-gray-100 p-4 text-gray-600 dark:bg-gray-800 dark:text-gray-300">
          {t("detail.notAvailable")}
        </p>
        <Link to="/documents" className="mt-3 inline-block text-brand-600 hover:underline">
          ← {t("detail.backToList")}
        </Link>
      </div>
    );
  }
  return <Detail key={document.data.id + document.data.status} doc={document.data} />;
}

function Detail({ doc }: { doc: DocumentDetail }) {
  const t = useTranslations("workflow");
  const tGraph = useTranslations("graph");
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
          "prose prose-sm sm:prose dark:prose-invert max-w-none min-h-[240px] rounded-b-xl border border-gray-200 bg-white p-4 focus:outline-none dark:border-gray-800 dark:bg-gray-900",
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
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/documents" className="text-sm text-brand-600 hover:underline">
          ← {t("detail.backToList")}
        </Link>
        <Link
          to={`/graph?type=document&id=${doc.id}`}
          className="text-sm text-brand-600 hover:underline"
        >
          {tGraph("title")}
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          {editable ? (
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label={t("detail.titleLabel")}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xl font-semibold dark:border-gray-700 dark:bg-gray-800 dark:text-white"
            />
          ) : (
            <h1 className="text-2xl font-semibold text-gray-800 dark:text-white">{doc.title}</h1>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
            <span>{t("documents.version")} {doc.version_number}</span>
            <span>· {t("detail.author")}: {doc.author_name}</span>
            <span>· {doc.department_name}</span>
            {doc.claimed_by_name && doc.status === "in_review" && (
              <span>· {t("detail.claimedBy")}: {doc.claimed_by_name}</span>
            )}
          </div>
        </div>
        <LevelBadge level={doc.confidentiality_level} />
        <StatusBadge status={doc.status} />
      </div>

      {/* Plain-language status banner (DL-07) — computed by the server. */}
      <div className={`mt-4 rounded-xl border p-4 ${BANNER_STYLES[doc.status]}`}>
        <p className="font-medium text-gray-800 dark:text-gray-100">{doc.status_banner.summary}</p>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
          <span className="font-medium">{t("detail.nextStep")}:</span> {doc.status_banner.next_step}
        </p>
        {doc.status === "draft" && doc.rejection_reason && (
          <p className="mt-2 text-sm text-red-700 dark:text-red-300">
            {t("detail.rejectionReason")}: {doc.rejection_reason}
          </p>
        )}
      </div>

      {doc.lineage.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-500 dark:text-gray-400">{t("detail.lineage")}:</span>
          {doc.lineage.map((v, i) => (
            <span key={v.id} className="flex items-center gap-2">
              {i > 0 && <span className="text-gray-400">←</span>}
              {v.id === doc.id ? (
                <span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-medium text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                  {t("documents.version")} {v.version_number} · {t(`documents.status.${v.status}`)}
                </span>
              ) : (
                <Link
                  to={`/documents/${v.id}`}
                  className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200"
                >
                  {t("documents.version")} {v.version_number} · {t(`documents.status.${v.status}`)}
                </Link>
              )}
            </span>
          ))}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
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
      <div className="mt-4 flex flex-wrap gap-2">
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
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium dark:border-gray-700 dark:text-gray-100"
          >
            {t("detail.saveChanges")}
          </button>
        )}
        {doc.status === "draft" && canManage && (
          <button
            type="button"
            disabled={submit.isPending}
            onClick={() => act(submit.mutate)}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {t("detail.submit")}
          </button>
        )}
        {doc.status === "in_review" && !doc.claimed_by && canReview && user?.id !== doc.author_id && (
          <button
            type="button"
            disabled={claim.isPending}
            onClick={() => act(claim.mutate)}
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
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
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
            >
              {t("detail.approve")}
            </button>
            <button
              type="button"
              onClick={() => setShowReject(true)}
              className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300"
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
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium dark:border-gray-700 dark:text-gray-100"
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
            className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {t("detail.newVersion")}
          </button>
        )}
        {doc.status === "approved" && isManager && (
          <button
            type="button"
            onClick={() => setConfirmArchive(true)}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium dark:border-gray-700 dark:text-gray-100"
          >
            {t("detail.archive")}
          </button>
        )}
        {savedNote && <span className="self-center text-sm text-green-700 dark:text-green-400">{t("detail.saved")}</span>}
      </div>

      {confirmArchive && (
        <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-700 dark:text-gray-200">{t("detail.archiveConfirm")}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={archive.isPending}
              onClick={() => {
                setConfirmArchive(false);
                act(archive.mutate);
              }}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {t("detail.archive")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmArchive(false)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm dark:border-gray-700 dark:text-gray-200"
            >
              {t("detail.cancel")}
            </button>
          </div>
        </div>
      )}

      {showReject && (
        <div className="mt-4 rounded-xl border border-red-200 bg-white p-4 dark:border-red-900 dark:bg-gray-900">
          <h2 className="font-medium text-gray-800 dark:text-white">{t("detail.rejectTitle")}</h2>
          <label className="mt-3 block">
            <span className="mb-1 block text-sm text-gray-600 dark:text-gray-300">{t("detail.rejectReasonLabel")}</span>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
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
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {t("detail.rejectConfirm")}
            </button>
            <button
              type="button"
              onClick={() => setShowReject(false)}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm dark:border-gray-700 dark:text-gray-200"
            >
              {t("detail.cancel")}
            </button>
          </div>
        </div>
      )}

      <h2 className="mt-6 mb-2 text-sm font-medium text-gray-500 dark:text-gray-400">
        {t("detail.content")} — {editable ? t("detail.editHint") : t("detail.readOnlyHint")}
      </h2>
      <EditorContent editor={editor} />
    </div>
  );
}
