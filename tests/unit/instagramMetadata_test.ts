import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parsePostMetadata } from "@integrations/instagram/instaloaderPostDownloader.ts";

Deno.test("parsePostMetadata reads the handle and caption", () => {
  const meta = parsePostMetadata(JSON.stringify({
    username: "leiaoanuncioateofinal",
    description: "Frescura\nsecond line",
    other: 1,
  }));
  assertEquals(meta?.username, "leiaoanuncioateofinal");
  assertEquals(meta?.description, "Frescura\nsecond line");
});

Deno.test("parsePostMetadata returns null when nothing useful is present", () => {
  assertEquals(parsePostMetadata("not json"), null);
  assertEquals(parsePostMetadata(JSON.stringify({ username: "", description: "" })), null);
  assertEquals(parsePostMetadata(JSON.stringify({ likes: 1 })), null);
});
