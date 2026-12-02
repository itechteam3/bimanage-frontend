import type { ManagerOptions, Socket, SocketOptions } from "socket.io-client";

/** The few socket methods the app uses (so tests can stand in a fake). */
export interface LiveSocket {
  connected: boolean;
  on(event: string, fn: (...args: any[]) => void): unknown;
  off(event: string, fn?: (...args: any[]) => void): unknown;
  emit(event: string, ...args: any[]): unknown;
  connect(): unknown;
  disconnect(): unknown;
}

type Opts = Partial<ManagerOptions & SocketOptions>;

/**
 * A socket whose Socket.io library loads in the background (its own chunk, so
 * it isn't part of the first download). Calls made before it loads are queued
 * and replayed in order.
 */
function deferredSocket(url: string, opts: Opts): LiveSocket {
  let real: Socket | null = null;
  const queue: Array<(s: Socket) => void> = [];
  const run = (fn: (s: Socket) => void) => (real ? fn(real) : queue.push(fn));
  import("socket.io-client")
    .then(({ io }) => {
      const socket = io(url, opts);
      real = socket;
      for (const fn of queue.splice(0)) fn(socket);
    })
    // Live updates are a bonus: without them pages still refresh as usual.
    .catch(() => undefined);
  return {
    get connected() {
      return real?.connected ?? false;
    },
    on: (event, fn) => run((s) => s.on(event, fn)),
    off: (event, fn) => run((s) => s.off(event, fn)),
    emit: (event, ...args) => run((s) => s.emit(event, ...args)),
    connect: () => run((s) => s.connect()),
    disconnect: () => run((s) => s.disconnect()),
  };
}

/**
 * Opens Socket.io connections. Tests replace `create`; under Vitest nothing
 * connects unless a test installs a fake.
 */
export const transport = {
  create: (url: string, opts: Opts): LiveSocket | null => (import.meta.env.MODE === "test" ? null : deferredSocket(url, opts)),
};
