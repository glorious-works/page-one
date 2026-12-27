/**
 * Only the lock holder may reconcile, edit or remove this script. A second window can
 * ask it to finish saving, but must never take its lock while it still has unsaved words.
 * The channel carries control messages only. The new owner reads the script from disk.
 *
 * Gives back a way to let go, which finishes once the script is really free to open again.
 */
export async function claim(
  id: string,
  handOver?: () => Promise<boolean>,
  requestTransfer = false,
): Promise<(() => Promise<void>) | undefined> {
  if (!navigator.locks) return async () => {};
  const name = `script ${id}`;
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(name) : undefined;
  const controller = new AbortController();
  const wait = requestTransfer && !!channel;
  const timer = wait ? window.setTimeout(() => controller.abort(), 12_000) : undefined;
  return new Promise<(() => Promise<void>) | undefined>((resolve, reject) => {
    const options = wait ? { signal: controller.signal } : { ifAvailable: true };
    const held: Promise<unknown> = navigator.locks.request(name, options, (lock) => {
      if (!lock) return resolve(undefined);
      clearTimeout(timer);
      if (channel) {
        channel.onmessage = async ({ data }) => {
          if (data === "request" && !(await handOver?.())) channel.postMessage("busy");
        };
      }
      return new Promise<void>((release) => resolve(async () => {
        channel?.close();
        release();
        await held;
      }));
    });
    held.catch((error) => {
      if (controller.signal.aborted) resolve(undefined);
      else reject(error);
    });
    if (channel && wait) {
      channel.onmessage = ({ data }) => {
        if (data === "busy") controller.abort();
      };
      channel.postMessage("request");
    }
  }).finally(() => clearTimeout(timer)).then((release) => {
    if (!release) channel?.close();
    return release;
  });
}
