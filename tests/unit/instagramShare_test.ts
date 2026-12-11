import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { extractInstagramShareToken, extractShortcode } from "@core/features/link/normalizers.ts";

Deno.test("extractInstagramShareToken recognizes /share/<token> links", () => {
  assertEquals(extractInstagramShareToken("/share/BAX56XFADI"), "BAX56XFADI");
  assertEquals(extractInstagramShareToken("/share/_-UEuLzgK/"), "_-UEuLzgK");
  assertEquals(extractInstagramShareToken("/share/reel/BAX56XFADI"), null);
  assertEquals(extractInstagramShareToken("/p/DgxO6AnjcSJ/"), null);
});

Deno.test("share tokens are not shortcodes", () => {
  assertEquals(extractShortcode("/share/BAX56XFADI"), null);
  assertEquals(extractShortcode("/p/DgxO6AnjcSJ/"), "DgxO6AnjcSJ");
});
