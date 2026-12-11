type NodeFetchSignal = {
  aborted: boolean;
  addEventListener: (type: "abort", listener: () => void, options?: { once?: boolean }) => void;
};

/**
 * grammy is built for node-fetch: it passes that library's AbortSignal plus
 * node-only `compress`/`agent` options, which Deno's Request constructor rejects.
 * Forward the abort through a native signal and drop the node-only fields.
 */
export function denoFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const { compress: _compress, agent: _agent, ...rest } = (init ?? {}) as Record<string, unknown>;
  let signal = rest.signal;
  if (signal && !(signal instanceof AbortSignal)) {
    const nodeSignal = signal as NodeFetchSignal;
    const ctrl = new AbortController();
    if (nodeSignal.aborted) ctrl.abort();
    else nodeSignal.addEventListener("abort", () => ctrl.abort(), { once: true });
    signal = ctrl.signal;
  }
  return globalThis.fetch(input, { ...rest, signal } as RequestInit);
}
