import { assertEquals, assertStrictEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { denoFetch } from "../../apps/bot/src/denoFetch.ts";

type Seen = { init: RequestInit | undefined };

function stubFetch(seen: Seen): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) => {
    seen.init = init;
    return Promise.resolve(new Response("ok"));
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

Deno.test("denoFetch drops node-only options and converts a foreign abort signal", async () => {
  const seen: Seen = { init: undefined };
  const restore = stubFetch(seen);
  try {
    let abortListener: (() => void) | undefined;
    const nodeSignal = {
      aborted: false,
      addEventListener: (_type: string, listener: () => void) => {
        abortListener = listener;
      },
    };

    await denoFetch("https://example.com", {
      method: "POST",
      compress: true,
      agent: {},
      signal: nodeSignal,
    } as unknown as RequestInit);

    const init = seen.init as RequestInit & { compress?: unknown; agent?: unknown };
    assertEquals(init.compress, undefined);
    assertEquals(init.agent, undefined);
    assertEquals(init.signal instanceof AbortSignal, true);

    abortListener?.();
    assertEquals((init.signal as AbortSignal).aborted, true);
  } finally {
    restore();
  }
});

Deno.test("denoFetch passes a native signal through untouched", async () => {
  const seen: Seen = { init: undefined };
  const restore = stubFetch(seen);
  try {
    const ctrl = new AbortController();
    await denoFetch("https://example.com", { signal: ctrl.signal });
    assertStrictEquals(seen.init?.signal, ctrl.signal);
  } finally {
    restore();
  }
});
