/**
 * Two windows writing the same script would undo each other's work, so only one may have it at
 * a time. Gives back a way to let go, or nothing if another window has it.
 */
export async function claim(
  id: string,
  options: { steal: boolean; onStolen: () => void },
): Promise<(() => void) | undefined> {
  if (!navigator.locks) return () => {};
  return new Promise((resolve) => {
    navigator.locks
      .request(
        `script ${id}`,
        options.steal ? { steal: true } : { ifAvailable: true },
        (lock) =>
          lock
            ? new Promise<void>((release) => resolve(release))
            : resolve(undefined),
      )
      // The only way this fails is another window taking the script over.
      .catch(options.onStolen);
  });
}
