import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parsePostMetadata } from "@integrations/instagram/instaloaderPostDownloader.ts";

Deno.test("parsePostMetadata reads the handle, caption and post URL", () => {
  const meta = parsePostMetadata(JSON.stringify({
    username: "leiaoanuncioateofinal",
    description: "Frescura\nsecond line",
    post_url: "https://www.instagram.com/reel/Dgz1_glqetG/",
    other: 1,
  }));
  assertEquals(meta?.username, "leiaoanuncioateofinal");
  assertEquals(meta?.description, "Frescura\nsecond line");
  assertEquals(meta?.url, "https://www.instagram.com/reel/Dgz1_glqetG/");
});

Deno.test("parsePostMetadata returns null when nothing useful is present", () => {
  assertEquals(parsePostMetadata("not json"), null);
  assertEquals(parsePostMetadata(JSON.stringify({ username: "", description: "" })), null);
  assertEquals(parsePostMetadata(JSON.stringify({ likes: 1 })), null);
});
