import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { extractShortcode, isInstagramSharePath } from "@core/features/link/normalizers.ts";

Deno.test("isInstagramSharePath recognizes /share/<token> links", () => {
  assertEquals(isInstagramSharePath("/share/BAX56XFADI"), true);
  assertEquals(isInstagramSharePath("/share/BAX56XFADI/"), true);
  assertEquals(isInstagramSharePath("/share/reel/BAX56XFADI"), false);
  assertEquals(isInstagramSharePath("/p/DgxO6AnjcSJ/"), false);
  assertEquals(isInstagramSharePath("/reel/DgxO6AnjcSJ/"), false);
});

Deno.test("share tokens are not shortcodes", () => {
  assertEquals(extractShortcode("/share/BAX56XFADI"), null);
  assertEquals(extractShortcode("/p/DgxO6AnjcSJ/"), "DgxO6AnjcSJ");
});
