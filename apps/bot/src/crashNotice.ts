import { redactSecrets } from "@shared/redact.ts";

/** Telegram caps messages at 4096 chars; escaping expands text up to 5x, so keep the raw detail short. */
const MAX_DETAIL_CHARS = 700;

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Chat notice for an unhandled bot error: the beginning of its stack, redacted and HTML-escaped. */
export function formatCrashNotice(error: unknown): string {
  const stack = error instanceof Error
    ? error.stack ?? `${error.name}: ${error.message}`
    : String(error);
  const detail = redactSecrets(stack).slice(0, MAX_DETAIL_CHARS);
  return `sipchan died lol:\n<pre>${escapeHtml(detail)}</pre>`;
}
