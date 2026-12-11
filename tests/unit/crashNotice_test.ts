import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { formatCrashNotice } from "../../apps/bot/src/crashNotice.ts";

Deno.test("formatCrashNotice includes the start of the stack trace", () => {
  const err = new TypeError("boom");
  const notice = formatCrashNotice(err);
  assert(notice.startsWith("sipchan died lol:\n<pre>"));
  assert(notice.includes("TypeError: boom"));
  assert(notice.includes("at "));
  assert(notice.endsWith("</pre>"));
});

Deno.test("formatCrashNotice escapes HTML in the trace", () => {
  const err = new Error("<script>alert(1)</script> & co");
  const notice = formatCrashNotice(err);
  assert(!notice.includes("<script>"));
  assert(notice.includes("&lt;script&gt;"));
  assert(notice.includes("&amp; co"));
});

Deno.test("formatCrashNotice redacts bot tokens", () => {
  const err = new Error(
    "request to https://api.telegram.org/bot123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/getMe failed",
  );
  const notice = formatCrashNotice(err);
  assert(!notice.includes("123456789:AAAA"));
  assert(notice.includes("&lt;redacted"));
});

Deno.test("formatCrashNotice keeps the message under Telegram's limit", () => {
  const err = new Error("&".repeat(5000));
  const notice = formatCrashNotice(err);
  assert(notice.length <= 4096);
});

