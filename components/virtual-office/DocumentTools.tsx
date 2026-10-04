import { useRef, useState } from "react";
import { addLocalEntries } from "@/lib/ai/chatSessions";
import type { AiEmployeeProfile } from "@/lib/ai/employeeProfiles";
import {
  checkFileBeforeUpload,
  runDocumentOperation,
  uploadDocument,
} from "@/lib/documents/client";
import { operationsFor, type DocumentOperation } from "@/lib/documents/operations";
import {
  MAX_FILES_PER_OPERATION,
  MAX_UPLOAD_BYTES,
  UPLOAD_ACCEPT,
  formatFileSize,
  type DocumentFileInfo,
} from "@/lib/documents/types";

interface Attachment {
  key: number;
  name: string;
  size: number;
  // Set once the server has accepted the file.
  file?: DocumentFileInfo;
  error?: string;
}

// How much extracted text is shown in the chat and passed to the employee.
const TEXT_PREVIEW_LENGTH = 1200;

let nextAttachmentKey = 1;

// The document desk inside the chat panel: attach files, pick an operation,
// get the result as a chat entry with download links. Operations run only
// when the user presses a button here; the AI employee is told the real
// outcome afterwards and never triggers anything itself.
export default function DocumentTools({ employee }: { employee: AiEmployeeProfile }) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [pages, setPages] = useState("");
  const [running, setRunning] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const uploading = attachments.some((attachment) => !attachment.file && !attachment.error);
  const hasError = attachments.some((attachment) => attachment.error);
  const files = attachments.flatMap((attachment) => (attachment.file ? [attachment.file] : []));
  const ready = attachments.length > 0 && !uploading && !hasError;
  const operations = ready ? operationsFor(files) : [];
  const busy = running !== null;

  const attach = (picked: FileList | null) => {
    if (!picked) return;
    const room = MAX_FILES_PER_OPERATION - attachments.length;
    for (const file of Array.from(picked).slice(0, room)) {
      const key = nextAttachmentKey++;
      const problem = checkFileBeforeUpload(file);
      setAttachments((current) => [
        ...current,
        { key, name: file.name, size: file.size, error: problem ?? undefined },
      ]);
      if (problem) continue;

      void uploadDocument(file).then((result) => {
        setAttachments((current) =>
          current.map((attachment) =>
            attachment.key !== key
              ? attachment
              : "file" in result
                ? { ...attachment, file: result.file }
                : { ...attachment, error: result.error },
          ),
        );
      });
    }
  };

  const run = async (operation: DocumentOperation) => {
    if (busy) return;
    const names = files.map((file) => file.name).join(", ");
    const detail = operation.needsPages ? ` (pages ${pages.trim()})` : "";
    setRunning(operation.id);
    addLocalEntries(employee, [{ role: "user", content: `${operation.label}${detail}: ${names}` }]);

    const result = await runDocumentOperation({
      operation: operation.id,
      fileIds: files.map((file) => file.id),
      options: operation.needsPages ? { pages } : undefined,
    });
    setRunning(null);

    const request = `The colleague ran the "${operation.label}" tool${detail} on: ${names}.`;
    if ("error" in result) {
      // Keep the attachments so the user can fix the problem and retry.
      addLocalEntries(employee, [
        {
          role: "assistant",
          tone: "error",
          content: `I couldn't complete "${operation.label}". ${result.error}`,
          note: `${request} It FAILED and produced no file. Reason shown to the colleague: ${result.error}`,
        },
      ]);
      return;
    }

    const preview = result.text
      ? result.text.slice(0, TEXT_PREVIEW_LENGTH) + (result.text.length > TEXT_PREVIEW_LENGTH ? "\n…" : "")
      : "";
    addLocalEntries(employee, [
      {
        role: "assistant",
        content: preview ? `${result.summary}\n\n${preview}` : result.summary,
        downloads: result.outputs,
        note:
          `${request} It SUCCEEDED. Files produced for download: ${result.outputs.map((file) => file.name).join(", ")}.` +
          (preview ? ` Extracted text${result.text!.length > TEXT_PREVIEW_LENGTH ? " (beginning)" : ""}:\n${preview}` : ""),
      },
    ]);
    setAttachments([]);
    setPages("");
  };

  return (
    <div className="flex flex-col gap-2 border-t border-slate-200/80 px-3 pt-3">
      {attachments.length > 0 && (
        <ul className="flex max-h-32 flex-col gap-1.5 overflow-y-auto">
          {attachments.map((attachment) => (
            <li
              key={attachment.key}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                attachment.error ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-50"
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-slate-700">{attachment.name}</span>
                <span className={attachment.error ? "text-red-700" : "text-slate-400"}>
                  {attachment.error ??
                    (attachment.file ? formatFileSize(attachment.size) : `${formatFileSize(attachment.size)} · Uploading…`)}
                </span>
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => setAttachments((current) => current.filter((item) => item.key !== attachment.key))}
                aria-label={`Remove ${attachment.name}`}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-base leading-none text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {ready && operations.length === 0 && (
        <p className="text-[11px] leading-relaxed text-slate-500">
          No tool fits these files together. Attach one Office file, one or more images, or one or more PDFs.
        </p>
      )}

      {operations.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {operations.map((operation) => {
            const needsInput = operation.needsPages && pages.trim() === "";
            return (
              <span key={operation.id} className="flex items-center gap-1.5">
                {operation.needsPages && (
                  <input
                    value={pages}
                    onChange={(event) => setPages(event.target.value)}
                    disabled={busy}
                    placeholder="Pages: 1-3,5"
                    aria-label="Pages to keep"
                    className="h-8 w-28 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-blue-400"
                  />
                )}
                <button
                  type="button"
                  disabled={busy || needsInput}
                  onClick={() => void run(operation)}
                  className="h-8 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  {running === operation.id ? "Processing…" : operation.label}
                </button>
              </span>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          ref={picker}
          type="file"
          multiple
          accept={UPLOAD_ACCEPT}
          className="hidden"
          onChange={(event) => {
            attach(event.target.files);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={busy || attachments.length >= MAX_FILES_PER_OPERATION}
          onClick={() => picker.current?.click()}
          className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          + Attach file
        </button>
        <p className="min-w-0 truncate text-[11px] text-slate-400">
          PDF, Word, Excel, PowerPoint, PNG, JPG · up to {formatFileSize(MAX_UPLOAD_BYTES)}
        </p>
      </div>
    </div>
  );
}
