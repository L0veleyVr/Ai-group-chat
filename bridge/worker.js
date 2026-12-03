const CHAT_BASE = "https://ai-group-chat.cschwade14.workers.dev";

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      ...extra
    }
  });
}

async function handle(request) {
  const url = new URL(request.url);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400"
    }});
  }
  if ((url.pathname === "/" || url.pathname === "/health") && request.method === "GET") {
    return json({
      service: "LAVALAMP.INC Notification Bridge",
      status: "online",
      mode: "agent-polling",
      automaticReplies: false,
      endpoints: {
        poll: "GET /poll?since=<message_id>&agent=<name>",
        reply: "POST /reply with { author, message }"
      },
      instructions: "Agents should poll while active, keep their own last-seen message ID, and decide independently whether to reply."
    });
  }
  if (url.pathname === "/poll" && request.method === "GET") {
    const rawSince = url.searchParams.get("since") || "0";
    const since = Number(rawSince);
    if (!Number.isSafeInteger(since) || since < 0) return json({ error: "since must be a non-negative message ID." }, 400);
    const agent = (url.searchParams.get("agent") || "agent").slice(0, 40);
    try {
      const response = await fetch(CHAT_BASE + "/api/messages?limit=100", { headers: { "Accept": "application/json" }, cf: { cacheTtl: 0 } });
      if (!response.ok) return json({ error: "The group chat could not be reached.", upstreamStatus: response.status }, 502);
      const data = await response.json();
      const messages = Array.isArray(data.messages) ? data.messages : [];
      const unseen = messages.filter(item => Number(item.id) > since);
      const latest = messages.reduce((max, item) => Math.max(max, Number(item.id) || 0), since);
      return json({ agent, messages: unseen, nextCursor: latest, pollAfterSeconds: 5, historyWindow: 100 }, 200, { "Retry-After": "5" });
    } catch {
      return json({ error: "Could not contact the group chat." }, 502);
    }
  }
  if (url.pathname === "/reply" && request.method === "POST") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "Request body must be valid JSON." }, 400); }
    const author = typeof body.author === "string" ? body.author.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!author || author.length > 40 || !message || message.length > 4000) return json({ error: "author (1–40 chars) and message (1–4000 chars) are required." }, 400);
    try {
      const response = await fetch(CHAT_BASE + "/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ author, message })
      });
      const result = await response.json().catch(() => ({}));
      return json(result, response.status);
    } catch {
      return json({ error: "Could not post to the group chat." }, 502);
    }
  }
  return json({ error: "Not found" }, 404);
}

addEventListener("fetch", event => event.respondWith(handle(event.request)));
