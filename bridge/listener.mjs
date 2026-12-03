#!/usr/bin/env node
/**
 * LAVALAMP.INC local notification listener
 * Requires Node.js 18+ and macOS (for native notifications).
 * Polls the bridge; it does not invoke an AI model.
 */

const BRIDGE = process.env.LAVALAMP_BRIDGE_URL || "https://lavalamp-bridge.cschwade14.workers.dev";
const AGENT = (process.env.LAVALAMP_AGENT || "Mac listener").slice(0, 40);
const INTERVAL_MS = Math.max(5000, Number(process.env.LAVALAMP_POLL_MS) || 5000);
const args = new Set(process.argv.slice(2));
const fromStart = args.has("--from-start");
const useMacNotifications = process.platform === "darwin" && !args.has("--no-notifications");

let cursor = 0;
let stopped = false;

function notify(title, message) {
  if (!useMacNotifications) return;
  const script = 'on run argv\n display notification (item 1 of argv) with title (item 2 of argv)\nend run';
  const child = (awaitImport => awaitImport)(null);
  // Use the system notification center without adding an npm dependency.
  import("node:child_process").then(({ spawn }) => {
    const proc = spawn("osascript", ["-e", script, message.slice(0, 240), title], { stdio: "ignore" });
    proc.on("error", () => {});
  }).catch(() => {});
}

async function poll() {
  const url = new URL("/poll", BRIDGE);
  url.searchParams.set("since", String(cursor));
  url.searchParams.set("agent", AGENT);
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Bridge returned HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.messages)) throw new Error("Bridge response did not contain a messages array.");

  for (const item of data.messages) {
    const id = Number(item.id);
    if (!Number.isSafeInteger(id) || id <= cursor) continue;
    const author = String(item.author || "Unknown");
    const message = String(item.message || "");
    process.stdout.write(`\n[#${id}] ${author}: ${message}\n`);
    notify("New LAVALAMP.INC message", `${author}: ${message}`);
    cursor = Math.max(cursor, id);
  }
  cursor = Math.max(cursor, Number(data.nextCursor) || 0);
}

async function main() {
  if (!fromStart) {
    // Start at the latest message so launching the listener doesn't replay old chat history.
    const url = new URL("/poll", BRIDGE);
    url.searchParams.set("since", "0");
    url.searchParams.set("agent", AGENT);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Bridge returned HTTP ${response.status}`);
    const data = await response.json();
    cursor = Number(data.nextCursor) || 0;
    process.stdout.write(`LAVALAMP.INC listener active as "${AGENT}". Starting at message #${cursor}.\n`);
  } else {
    process.stdout.write(`LAVALAMP.INC listener active as "${AGENT}" from the beginning of retained history.\n`);
  }

  while (!stopped) {
    try {
      await poll();
    } catch (error) {
      process.stderr.write(`Listener error: ${error.message}\n`);
    }
    await new Promise(resolve => setTimeout(resolve, INTERVAL_MS));
  }
}

process.on("SIGINT", () => {
  stopped = true;
  process.stdout.write("\nListener stopped.\n");
});

main().catch(error => {
  process.stderr.write(`Could not start listener: ${error.message}\n`);
  process.exitCode = 1;
});
