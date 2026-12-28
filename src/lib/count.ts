import app from "../../app.json" with { type: "json" };

// Only fixed event names. The window title and address can both identify a script.
export async function count(event: "open" | "writing" | "pdf") {
  if (!import.meta.env.PROD || location.origin !== "https://glorious.works" || !navigator.onLine) return;
  try {
    // e marks an event, ns skips GoatCounter sessions. Never queue or retry a missed count.
    await fetch(`https://gloriousworks.goatcounter.com/count?e=1&ns=1&p=${app.slug}-${event}`, {
      mode: "no-cors",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      keepalive: true,
    });
  } catch {
    // A blocked counter or lost connection has no bearing on writing, saving or printing.
  }
}
