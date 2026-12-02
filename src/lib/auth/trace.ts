// CI-only tracing for a flaky-test hunt: a few flow tests lose their session
// mid-test on CI runners only. This logs who ended the session, with the
// error and stack, so the next flaky run names the cause. In the app build
// MODE is never "test", so this compiles to nothing.
type Env = { process?: { env?: Record<string, string | undefined>; stderr?: { write: (s: string) => void } } };
type TestState = { __currentTest?: string };

export function traceAuth(event: string, detail?: unknown) {
  if (import.meta.env.MODE !== "test") return;
  const proc = (globalThis as Env).process;
  if (!proc?.env?.CI) return;
  const stack = new Error().stack ?? "";
  // tokenStore.clear() from a test's own afterEach is expected; skip it.
  if (event === "tokenStore.clear" && /\.test\.tsx?/.test(stack) && !/AuthProvider|client\.ts/.test(stack)) return;
  const what =
    detail instanceof Error
      ? `${detail.name}: ${detail.message} (kind=${(detail as { kind?: string }).kind}, status=${(detail as { status?: number }).status})`
      : String(detail ?? "");
  const test = (globalThis as TestState).__currentTest ?? "";
  const frames = stack.split("\n").slice(2, 9).join("\n");
  // Written straight to stderr: CI's reporter hides console output of tests that
  // pass, including ones that pass on the retry, which are exactly the flaky ones.
  proc.stderr?.write(`[auth-trace] ${event} ${what} | ${test}\n${frames}\n`);
}
