import type { BotContext } from "../context.ts";
import { DenoTempFiles, InstaloaderPostDownloader, resolveInstagramShareShortcode } from "@integrations/mod.ts";
import type { LinkCachePort } from "@core/contracts/cachePorts.ts";
import { extractInstagramShareToken, extractShortcode, getInstagramPathname, fixInstagramUrl } from "@core/features/link/normalizers.ts";
import { storeLink } from "@core/features/link/duplicateLinks.ts";
import { generateProgressBar } from "@shared/progressBar.ts";
import { renderTemplate } from "@core/tenancy/tenantSettings.ts";
import { loggerFor } from "../logger.ts";
import {
  describeMediaPostFailure,
  isTelegramFloodWait,
  notifyChatAfterError,
  withFloodWaitRetry,
} from "../telegramErrors.ts";
import { InputFile } from "npm:grammy@1.36.0";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Telegram rejects captions over 1024 characters. */
function truncateCaption(text: string, max = 1024): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join("")}…`;
}

export function createInstagramHandler(deps: { linkCache: LinkCachePort }) {
  const temp = new DenoTempFiles();

  return async function instagramHandler(ctx: BotContext) {
    const logger = loggerFor(ctx);
    const tenant = ctx.tenant;
    const msg = ctx.message;
    if (!tenant || !msg || typeof msg.text !== "string") return;
    if (!tenant.settings.featureFlags.instagramDownload || !tenant.settings.instagram.preferNativeDownload) return;

    const entities = msg.entities ?? [];
    // Only handle when the message contains exactly one url entity.
    const urlEntities = entities.filter((e) => e.type === "url");
    if (urlEntities.length !== 1) return;
    const url = msg.text.slice(urlEntities[0].offset, urlEntities[0].offset + urlEntities[0].length);
    const pathname = getInstagramPathname(url);
    if (!pathname) return;

    let shortcode = extractShortcode(pathname);
    if (!shortcode && extractInstagramShareToken(pathname)) {
      shortcode = await resolveInstagramShareShortcode(url);
      logger.info("[instagramHandler] resolved Instagram share link", { url, shortcode });
    }
    if (!shortcode) return;

    logger.info("[instagramHandler] Instagram download triggered", {
      url,
      pathname,
      shortcode,
    });

    const author = msg.from?.first_name ?? msg.from?.username ?? "Someone";
    const dateMs = (msg.date ?? Math.floor(Date.now() / 1000)) * 1000;

    // Delete original early (legacy behavior).
    if (tenant.settings.instagram.deleteOriginalMessage) {
      await ctx.api.deleteMessage(tenant.chatId, msg.message_id).catch(() => { });
    }

    // Progress message.
    const progress = tenant.settings.instagram.progressUpdates
      ? await ctx.api.sendMessage(tenant.chatId, `${generateProgressBar(1, 5)} Fetching Instagram media...`)
      : null;

    const reporter = progress
      ? async (text: string) => {
        await ctx.api.editMessageText(tenant.chatId, progress.message_id, text).catch(() => { });
      }
      : undefined;

    // gallery-dl no longer supports username/password login for Instagram
    // (its `_login_impl` for the instagram extractor returns empty cookies and logs
    // "Login with username & password is no longer supported. Use browser cookies instead.").
    // Authenticated Instagram downloads MUST be done via a cookies.txt exported from a
    // logged-in browser session.
    const igDownloader = new InstaloaderPostDownloader({
      command: Deno.env.get("GALLERY_DL_CMD") ?? Deno.env.get("INSTALOADER_CMD") ?? undefined,
      cookiesFile: Deno.env.get("INSTAGRAM_COOKIES_FILE") ?? Deno.env.get("GALLERY_DL_COOKIES_FILE") ??
        Deno.env.get("COOKIES_FILE") ?? "cookies.txt",
    });

    logger.info("[instagramHandler] gallery-dl using cookies file (--cookies)", {
      cookiesFile: igDownloader.resolvedCookiesFile,
    });

    let tempDir: string | null = null;
    try {
      tempDir = await temp.createTempDir("nodobot-ig-");
      if (reporter) await reporter(`${generateProgressBar(2, 5)} Downloading media...`);

      const post = await igDownloader.downloadPost(shortcode, tempDir);
      if (post.media.length === 0) throw new Error("instagram: no media items");

      logger.debug("[instagramHandler] gallery-dl download finished", {
        itemCount: post.media.length,
        hasMetadata: Boolean(post.username || post.description),
      });

      const items: { kind: "image" | "video"; path: string; caption?: string }[] = post.media.map((d) => ({
        kind: d.kind,
        path: d.path,
      }));

      const template = tenant.settings.instagram.postTemplate;
      const description = escapeHtml(post.description ?? "").trim();
      const descriptionInline = template.includes("{description}");
      const caption = truncateCaption(renderTemplate(template, {
        author,
        count: String(items.length),
        account: post.username ? `@${escapeHtml(post.username)}` : "",
        description: descriptionInline ? description : "",
        url: post.url ?? `https://www.instagram.com/p/${shortcode}/`,
      })).trimEnd();
      // Remove progress before media so "Sending to chat..." never stays next to the album.
      if (progress) {
        await ctx.api.deleteMessage(tenant.chatId, progress.message_id).catch(() => { });
      }
      // Telegram albums max 10.
      const batchSize = Math.min(tenant.settings.instagram.maxMediaGroupSize, 10);
      for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize).map((it, idx) => ({
          ...it,
          caption: i === 0 && idx === 0 ? caption : undefined,
        }));
        logger.debug("[instagramHandler] sending media batch", {
          batchSize: batch.length,
          totalItems: items.length,
        });
        if (batch.length === 1) {
          // Telegram media groups need 2-10 items; a single item goes as photo/video.
          const it = batch[0];
          const file = new InputFile(it.path);
          await withFloodWaitRetry(async () => {
            if (it.kind === "video") {
              await ctx.api.sendVideo(tenant.chatId, file, { caption: it.caption, parse_mode: "HTML" });
            } else {
              await ctx.api.sendPhoto(tenant.chatId, file, { caption: it.caption, parse_mode: "HTML" });
            }
          });
          continue;
        }
        await withFloodWaitRetry(() =>
          ctx.api.sendMediaGroup(
            tenant.chatId,
            batch.map((it) => ({
              type: it.kind === "video" ? "video" : "photo",
              media: new InputFile(it.path),
              caption: it.caption,
              parse_mode: "HTML",
            })) as any,
          )
        );
      }

      // Telegram albums carry one caption (on the first item); post the description below it.
      if (description && !descriptionInline) {
        await ctx.api.sendMessage(tenant.chatId, truncateCaption(description, 4096), {
          parse_mode: "HTML",
          link_preview_options: { is_disabled: true },
        }).catch((sendErr: unknown) => {
          logger.warn("[instagramHandler] failed to send post description", {
            error: sendErr instanceof Error ? sendErr.message : String(sendErr),
          });
        });
      }

      if (tenant.settings.featureFlags.duplicateLinks) {
        await storeLink({
          tenantId: tenant.tenantId,
          url,
          author,
          dateMs,
          cache: deps.linkCache,
          cacheSize: tenant.settings.duplicateLinks.cacheSize,
        });
      }
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e);
      logger.error("[instagramHandler] Instagram download failed", {
        error: errMsg,
      });
      if (progress) {
        await ctx.api.deleteMessage(tenant.chatId, progress.message_id).catch(() => { });
      }

      const code = e !== null && typeof e === "object"
        ? (e as { error_code?: unknown }).error_code
        : undefined;
      const isTelegramSendError = isTelegramFloodWait(e) ||
        typeof code === "number" ||
        /Call to 'send(?:MediaGroup|Photo|Video|Message)' failed/i.test(errMsg);

      // URL fixer is only a fallback for download failures, not Telegram send/rate-limit errors.
      if (!isTelegramSendError && tenant.settings.featureFlags.instagramFallbackFix) {
        const fixed = fixInstagramUrl(pathname, tenant.settings.instagram.fallbackFixDomain);
        await ctx.api.sendMessage(tenant.chatId, `<b>${author}</b> posted:\n${fixed}`, { parse_mode: "HTML" }).catch(() => { });
      } else {
        const userMessage = describeMediaPostFailure(e, "Instagram");
        logger.info("[instagramHandler] explaining failure to chat", { userMessage });
        await notifyChatAfterError({
          err: e,
          send: () => ctx.api.sendMessage(tenant.chatId, userMessage),
          onSendFailure: (sendErr) => {
            logger.warn("[instagramHandler] failed to send error notice to chat", {
              error: sendErr instanceof Error ? sendErr.message : String(sendErr),
            });
          },
        });
      }
    } finally {
      if (tempDir) await temp.removePath(tempDir);
    }
  };
}
