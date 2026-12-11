import { extractShortcodeFromOEmbedHtml } from "@core/features/link/normalizers.ts";

/**
 * Resolves a `/share/<token>` link to its post shortcode through Instagram's
 * public oEmbed endpoint. The share URL itself does not redirect reliably: the
 * response depends on the caller's IP and login state, so it cannot be followed.
 */
export async function resolveInstagramShareShortcode(shareUrl: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://www.instagram.com/api/v1/oembed/?url=${encodeURIComponent(shareUrl)}`,
    );
    if (!res.ok) return null;
    const data = await res.json() as { html?: unknown };
    return typeof data.html === "string" ? extractShortcodeFromOEmbedHtml(data.html) : null;
  } catch {
    return null;
  }
}
