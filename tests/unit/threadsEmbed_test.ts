import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseThreadsEmbedHtml } from "@integrations/threads/threadsEmbed.ts";

const FIXTURE = `
<div class="Header"><img src="https://scontent.example/t51.2885-19/avatar_n.jpg" alt="some.user"></div>
<div class="BodyTextContainer"><span>Hello &amp; welcome, this is <b>bold</b></span></div>
<div class="Media">
  <img class="img" src="https://scontent.example/v/t51.82787-15/photo1_n.jpg?stp=dst-jpg&amp;x=1">
  <source src="https://scontent.example/o1/v/t16/video1.mp4?x=1&amp;y=2">
  <img class="img" src="https://scontent.example/v/t51.82787-19/profile_n.jpg">
</div>
`;

Deno.test("parseThreadsEmbedHtml reads text, author and media in order", () => {
  const post = parseThreadsEmbedHtml(FIXTURE);
  assertEquals(post.username, "some.user");
  assertEquals(post.text, "Hello & welcome, this is bold");
  assertEquals(post.media.length, 2);
  assertEquals(post.media[0].kind, "image");
  assertEquals(post.media[0].url, "https://scontent.example/v/t51.82787-15/photo1_n.jpg?stp=dst-jpg&x=1");
  assertEquals(post.media[1].kind, "video");
  assertEquals(post.media[1].url, "https://scontent.example/o1/v/t16/video1.mp4?x=1&y=2");
});

Deno.test("parseThreadsEmbedHtml handles a post without text", () => {
  const post = parseThreadsEmbedHtml(
    '<img class="img" src="https://scontent.example/v/t51.82787-15/photo_n.jpg">',
  );
  assertEquals(post.text, undefined);
  assertEquals(post.media.length, 1);
});
