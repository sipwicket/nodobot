import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseThreadsEmbedHtml } from "@integrations/threads/threadsEmbed.ts";

const IMAGE_POST = `
<div class="AvatarHeader">
  <a class="AvatarFollowLink"><img class="img" src="https://scontent.example/t51.2885-19/avatar_n.jpg" alt="some.user"></a>
</div>
<div class="BodyTextContainer"><span>Hello &amp; welcome, this is <b>bold</b></span></div>
<div class="MediaContainer">
  <div class="MediaScrollImageContainer">
    <img class="img" src="https://scontent.example/v/t51.82787-15/photo1_n.jpg?stp=dst-jpg&amp;x=1" alt="">
  </div>
  <div class="MediaScrollImageContainer">
    <img class="img" src="https://scontent.example/v/t51.82787-15/photo2_n.jpg" alt="">
  </div>
  <div class="MediaScrollImageContainer">
    <img class="img" src="https://scontent.example/v/t51.82787-19/profile_n.jpg" alt="">
  </div>
</div>
`;

const VIDEO_POST = `
<div class="AvatarHeader">
  <a class="AvatarFollowLink"><img class="img" src="https://scontent.example/t51.2885-19/avatar_n.jpg" alt="news.user"></a>
</div>
<div class="SingleInnerMediaContainerVideo SingleInnerMediaContainer">
  <video controls="1"><source src="https://scontent.example/o1/v/t16/f2/video1?x=1&amp;y=2"></video>
</div>
<div class="PostDateContainer"><span>Yesterday</span></div>
<img class="img" src="https://scontent.example/v/t51.82787-15/elsewhere_n.jpg" alt="">
`;

Deno.test("parseThreadsEmbedHtml reads text, author and post media only", () => {
  const post = parseThreadsEmbedHtml(IMAGE_POST);
  assertEquals(post.username, "some.user");
  assertEquals(post.text, "Hello & welcome, this is bold");
  assertEquals(post.media.length, 2);
  assertEquals(post.media[0].url, "https://scontent.example/v/t51.82787-15/photo1_n.jpg?stp=dst-jpg&x=1");
  assertEquals(post.media[0].kind, "image");
  assertEquals(post.media[1].url, "https://scontent.example/v/t51.82787-15/photo2_n.jpg");
});

Deno.test("parseThreadsEmbedHtml keeps videos inside the media container only", () => {
  const post = parseThreadsEmbedHtml(VIDEO_POST);
  assertEquals(post.username, "news.user");
  assertEquals(post.text, undefined);
  assertEquals(post.media.length, 1);
  assertEquals(post.media[0].kind, "video");
  assertEquals(post.media[0].url, "https://scontent.example/o1/v/t16/f2/video1?x=1&y=2");
});
