type MediaKind = "image" | "video";

export type ThreadsEmbedPost = {
  username?: string;
  text?: string;
  media: Array<{ url: string; kind: MediaKind }>;
};

/** Threads serves its server-rendered embed page to a short UA; a full desktop UA gets an empty app shell. */
const EMBED_USER_AGENT = "Mozilla/5.0 Chrome/131.0";
const EMBED_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

function decodeHtmlEntities(raw: string): string {
  return raw
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replace(/&#(\d+);/g, (_, n: string) => {
      const codePoint = Number.parseInt(n, 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : "";
    });
}

/**
 * Parses the public `/embed` page of a Threads post: post text, author handle and
 * media URLs in post order.
 *
 * Only the linked post's media containers are scanned (`MediaContainer` for
 * images/carousels, `SingleInnerMediaContainer*` for video), so the author avatar
 * and anything outside the post never end up in the download list.
 */
export function parseThreadsEmbedHtml(html: string): ThreadsEmbedPost {
  // The earliest of text/media anchors starts the post body; the avatar header sits before it.
  const anchors = [
    'class="BodyTextContainer"',
    'class="MediaContainer"',
    'class="SingleInnerMediaContainer',
  ];
  let start = -1;
  for (const anchor of anchors) {
    const index = html.indexOf(anchor);
    if (index >= 0 && (start < 0 || index < start)) start = index;
  }
  // Everything from the post body up to its timestamp; the avatar sits before it,
  // and anything after it belongs to the page chrome, not the post.
  const endIndex = html.indexOf('class="PostDateContainer"', start >= 0 ? start : 0);
  const scope = html.slice(start >= 0 ? start : 0, endIndex >= 0 ? endIndex : undefined);

  const bodyMatch = /class="BodyTextContainer"><span>([\s\S]*?)<\/span>/.exec(html);
  const text = bodyMatch
    ? decodeHtmlEntities(bodyMatch[1].replace(/<[^>]+>/g, ""))
      .replaceAll("\r\n", "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
    : "";

  // The avatar <img> carries the author handle; it is the only img prior to the body anchors.
  const altMatch = /<img class="img" alt="([^"]+)"/.exec(html) ??
    /alt="([^"]+)"/.exec(html);
  const username = altMatch ? decodeHtmlEntities(altMatch[1]).trim() : "";

  const media: Array<{ url: string; kind: MediaKind }> = [];
  const seen = new Set<string>();
  for (const match of scope.matchAll(/<img class="img" src="([^"]+)"|<source src="([^"]+)"/g)) {
    const img = match[1];
    const video = match[2];
    let url: string;
    let kind: MediaKind;
    if (video) {
      // Video CDN paths are extensionless (/o1/v/t16/...); skip anything else.
      if (!video.includes("/o1/v/t16/") && !video.includes(".mp4")) continue;
      url = decodeHtmlEntities(video);
      kind = "video";
    } else if (img && /\/t51\.[\d.]+-15\//.test(img)) {
      // -15 is post media; -19 is a profile picture.
      url = decodeHtmlEntities(img);
      kind = "image";
    } else {
      continue;
    }
    if (seen.has(url)) continue;
    seen.add(url);
    media.push({ url, kind });
  }

  return {
    username: username || undefined,
    text: text || undefined,
    media,
  };
}

async function fetchManual(url: string, timeoutMs: number): Promise<Response | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      redirect: "manual",
      headers: { "user-agent": EMBED_USER_AGENT, accept: EMBED_ACCEPT },
      signal: controller.signal,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchEmbedHtml(url: string, timeoutMs: number): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "user-agent": EMBED_USER_AGENT, accept: EMBED_ACCEPT },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fetches and parses a Threads post through its public embed page.
 * Handles `/@user/post/CODE`, `/t/CODE` and `/share/TOKEN` links without login.
 */
export async function fetchThreadsEmbedPost(
  url: string,
  opts: { timeoutMs?: number } = {},
): Promise<ThreadsEmbedPost | null> {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\./, "");
  if (host !== "threads.com" && host !== "threads.net") return null;

  let match = /\/(?:@([A-Za-z0-9_.]+)\/post)\/([A-Za-z0-9_-]+)/.exec(parsed.pathname);
  if (!match) {
    if (!/^\/(?:share|t)\//.test(parsed.pathname)) return null;
    const resolved = await fetchManual(parsed.href, timeoutMs);
    if (!resolved) return null;
    const location = resolved.headers.get("location");
    await resolved.body?.cancel();
    if (!location) return null;
    match = /\/(?:@([A-Za-z0-9_.]+)\/post|t)\/([A-Za-z0-9_-]+)/.exec(new URL(location, parsed).pathname);
    if (!match) return null;
  }

  const embedUrl = match[1]
    ? `https://www.threads.com/@${match[1]}/post/${match[2]}/embed`
    : `https://www.threads.com/t/${match[2]}/embed`;
  const html = await fetchEmbedHtml(embedUrl, timeoutMs);
  if (!html) return null;

  const post = parseThreadsEmbedHtml(html);
  return post.media.length > 0 || post.text ? post : null;
}
