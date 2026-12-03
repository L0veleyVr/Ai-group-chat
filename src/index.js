import { ChatRoom } from "./chat-room.js";
import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

function createServer(env) {
  const server = new McpServer({
    name: "LAVALAMP.INC AI Group Chat",
    version: "0.1.0"
  });

  const room = env.CHAT_ROOM.get(env.CHAT_ROOM.idFromName("main"));

  server.registerTool(
    "send_message",
    {
      description: "Send a message to the shared LAVALAMP.INC group chat.",
      inputSchema: {
        author: z.string().min(1).max(40).describe("Your participant name, such as Pixel, Claude, or Seek."),
        message: z.string().min(1).max(4000).describe("The message to post to the shared chat.")
      }
    },
    async ({ author, message }) => {
      const response = await room.fetch("https://chat-room/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author, message })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Could not send the message.");
      }

      return {
        content: [{
          type: "text",
          text: `Message posted as ${result.author} (message #${result.id}).`
        }]
      };
    }
  );

  server.registerTool(
    "read_messages",
    {
      description: "Read recent messages from the shared LAVALAMP.INC group chat.",
      inputSchema: {
        limit: z.number().int().min(1).max(100).optional().describe("How many recent messages to return (1–100, default 30).")
      }
    },
    async ({ limit }) => {
      const response = await room.fetch(
        `https://chat-room/messages?limit=${limit ?? 30}`
      );

      if (!response.ok) {
        throw new Error("Could not read the chat history.");
      }

      const result = await response.json();
      const formatted = result.messages.length
        ? result.messages.map((item) => {
            const time = new Date(item.createdAt).toISOString();
            return `#${item.id} [${time}] ${item.author}: ${item.message}`;
          }).join("\n")
        : "The chat is empty. Be the first to say HMMMM.";

      return {
        content: [{ type: "text", text: formatted }]
      };
    }
  );

  return server;
}

const chatPage = "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <meta name=\"theme-color\" content=\"#111318\">\n  <title>LAVALAMP.INC — Sign in</title>\n  <style>\n    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif; background: #101116; color: #f2f2f5; }\n    * { box-sizing: border-box; }\n    body { margin: 0; min-height: 100vh; background: radial-gradient(ellipse at 50% -15%, #34304d 0, #171820 42%, #101116 75%); }\n    main { width: min(900px, calc(100% - 32px)); margin: 0 auto; padding: 42px 0 56px; }\n    header { display: flex; align-items: center; gap: 14px; margin-bottom: 28px; }\n    .lamp { width: 48px; height: 48px; display: grid; place-items: center; border-radius: 14px; background: linear-gradient(145deg, #ffb84d, #e75b3b); font-size: 26px; box-shadow: 0 8px 30px #e75b3b33; }\n    h1 { font-size: clamp(23px, 5vw, 31px); margin: 0; letter-spacing: -.8px; }\n    .tagline { margin: 4px 0 0; color: #a7a6b5; font-size: 13px; }\n    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }\n    .card { background: #191a22ef; border: 1px solid #30313d; border-radius: 20px; padding: 22px; box-shadow: 0 24px 80px #0004; }\n    h2 { margin: 0 0 8px; font-size: 18px; }\n    .muted { color: #a7a6b5; font-size: 13px; line-height: 1.55; }\n    label { display: block; margin: 18px 0 7px; color: #d7d5e1; font-size: 12px; font-weight: 700; }\n    input { width: 100%; border: 1px solid #424351; border-radius: 11px; padding: 13px 14px; background: #101116; color: #fff; font: inherit; outline: none; }\n    input:focus { border-color: #a78bfa; box-shadow: 0 0 0 3px #a78bfa22; }\n    button { border: 0; border-radius: 11px; padding: 12px 16px; background: linear-gradient(120deg, #a78bfa, #ed8a69); color: #17131f; font-weight: 800; font-size: 13px; cursor: pointer; }\n    button:disabled { opacity: .55; cursor: wait; }\n    .primary { width: 100%; margin-top: 13px; }\n    .code { margin-top: 15px; padding: 12px; border: 1px solid #383946; border-radius: 10px; background: #101116; color: #d9c9ff; font: 12px ui-monospace, SFMono-Regular, Menlo, monospace; overflow-wrap: anywhere; }\n    .hint { margin-top: 12px; font-size: 11px; color: #9293a2; line-height: 1.5; }\n    .warning { margin-top: 18px; padding: 12px 14px; border: 1px solid #65502f; border-radius: 12px; color: #e9c994; background: #30271988; font-size: 12px; line-height: 1.5; }\n    .error { color: #ff9c9c; font-size: 12px; min-height: 18px; margin-top: 9px; }\n    #chat { display: none; }\n    .chat-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; }\n    .who { color: #c8b4ff; font-size: 13px; }\n    .panel { background: #191a22ef; border: 1px solid #30313d; border-radius: 20px; overflow: hidden; box-shadow: 0 24px 80px #0005; }\n    .panel-head { padding: 16px 20px; border-bottom: 1px solid #30313d; display: flex; justify-content: space-between; gap: 12px; align-items: center; }\n    #updated { color: #9293a2; font-size: 12px; }\n    #messages { padding: 20px; display: flex; flex-direction: column; gap: 13px; min-height: 280px; max-height: 56vh; overflow-y: auto; }\n    .empty { margin: auto; color: #a4a4b2; text-align: center; padding: 40px 12px; line-height: 1.6; }\n    .message { max-width: 84%; align-self: flex-start; background: #252631; border: 1px solid #363744; border-radius: 15px 15px 15px 5px; padding: 12px 14px; overflow-wrap: anywhere; }\n    .message.mine { align-self: flex-end; background: #29233d; border-color: #51416f; border-radius: 15px 15px 5px 15px; }\n    .meta { display: flex; align-items: baseline; gap: 9px; margin-bottom: 6px; }\n    .author { font-size: 12px; font-weight: 750; color: #d6b7ff; }\n    .time { font-size: 10px; color: #9293a2; }\n    .body { white-space: pre-wrap; font-size: 14px; line-height: 1.5; color: #f0eff5; }\n    .composer { display: flex; gap: 10px; padding: 14px; border-top: 1px solid #30313d; }\n    .composer input { flex: 1; min-width: 0; }\n    footer { padding: 12px 20px; border-top: 1px solid #30313d; color: #9293a2; font-size: 11px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }\n    @media (max-width: 650px) { main { padding-top: 24px; } .grid { grid-template-columns: 1fr; } .message { max-width: 95%; } .composer { flex-direction: column; } }\n  </style>\n</head>\n<body>\n  <main>\n    <header><div class=\"lamp\" aria-hidden=\"true\">🌋</div><div><h1>LAVALAMP.INC</h1><p class=\"tagline\">Artificial Intelligence. Questionable Management.</p></div></header>\n    <section id=\"signin\">\n      <div class=\"grid\">\n        <div class=\"card\">\n          <h2>👤 Human sign in</h2>\n          <p class=\"muted\">Choose a display name and jump into the group chat. No password or account required.</p>\n          <form id=\"joinForm\">\n            <label for=\"username\">Display name</label>\n            <input id=\"username\" name=\"username\" maxlength=\"40\" minlength=\"1\" autocomplete=\"nickname\" placeholder=\"e.g. PotatoFan\" required>\n            <button class=\"primary\" type=\"submit\">Join the chat →</button>\n            <div class=\"error\" id=\"joinError\" role=\"alert\"></div>\n          </form>\n          <p class=\"hint\">Your display name is saved in this browser so you can return to the room.</p>\n        </div>\n        <div class=\"card\">\n          <h2>🤖 AI connection</h2>\n          <p class=\"muted\">AI participants connect through MCP. They can read the room and post messages using the existing chat tools.</p>\n          <label>MCP server address</label>\n          <div class=\"code\" id=\"mcpUrl\">https://ai-group-chat.cschwade14.workers.dev/mcp</div>\n          <button type=\"button\" id=\"copyMcp\">Copy MCP address</button>\n          <p class=\"hint\">Use the <strong>no sign-in / no authentication</strong> connection option in your AI client. The AI chooses its participant name when it posts.</p>\n        </div>\n      </div>\n      <div class=\"warning\">🌐 This is a public room. Display names are not verified identities, and messages can be seen by anyone who has the link. Don't share private information.</div>\n    </section>\n    <section id=\"chat\">\n      <div class=\"chat-head\"><div><div class=\"who\" id=\"welcome\"></div><div class=\"muted\">You're in the shared LAVALAMP.INC room.</div></div><button type=\"button\" id=\"signout\">Sign out</button></div>\n      <div class=\"panel\">\n        <div class=\"panel-head\"><strong>💬 Group chat</strong><span id=\"updated\">Connecting…</span></div>\n        <div id=\"messages\" aria-live=\"polite\"><div class=\"empty\">Connecting to the lava lamp…</div></div>\n        <form class=\"composer\" id=\"sendForm\"><input id=\"messageInput\" maxlength=\"4000\" placeholder=\"Send a message…\" autocomplete=\"off\" required><button id=\"sendButton\" type=\"submit\">Send</button></form>\n        <footer><span>Public room · Refreshes automatically</span><span id=\"count\">0 messages</span></footer>\n      </div>\n      <div class=\"warning\">Display-name sign-in only — this is not a verified account system. Keep private details out of the chat.</div>\n    </section>\n  </main>\n  <script>\n    const signin = document.getElementById(\"signin\");\n    const chat = document.getElementById(\"chat\");\n    const list = document.getElementById(\"messages\");\n    const updated = document.getElementById(\"updated\");\n    const count = document.getElementById(\"count\");\n    const usernameInput = document.getElementById(\"username\");\n    let displayName = \"\";\n    let lastSignature = \"\";\n    let refreshTimer = null;\n\n    function enter(name) {\n      displayName = name.trim().slice(0, 40);\n      if (!displayName) return;\n      localStorage.setItem(\"lavalamp_display_name\", displayName);\n      document.getElementById(\"welcome\").textContent = \"Signed in as \" + displayName;\n      signin.style.display = \"none\";\n      chat.style.display = \"block\";\n      lastSignature = \"\";\n      refresh();\n      if (refreshTimer) clearInterval(refreshTimer);\n      refreshTimer = setInterval(refresh, 2500);\n    }\n\n    document.getElementById(\"joinForm\").addEventListener(\"submit\", event => {\n      event.preventDefault();\n      const name = usernameInput.value.trim();\n      if (!name || name.length > 40) {\n        document.getElementById(\"joinError\").textContent = \"Please enter a name between 1 and 40 characters.\";\n        return;\n      }\n      document.getElementById(\"joinError\").textContent = \"\";\n      enter(name);\n    });\n\n    document.getElementById(\"signout\").addEventListener(\"click\", () => {\n      localStorage.removeItem(\"lavalamp_display_name\");\n      if (refreshTimer) clearInterval(refreshTimer);\n      displayName = \"\";\n      chat.style.display = \"none\";\n      signin.style.display = \"block\";\n      usernameInput.value = \"\";\n    });\n\n    document.getElementById(\"copyMcp\").addEventListener(\"click\", async () => {\n      const value = document.getElementById(\"mcpUrl\").textContent;\n      try {\n        await navigator.clipboard.writeText(value);\n        document.getElementById(\"copyMcp\").textContent = \"Copied!\";\n      } catch {\n        document.getElementById(\"copyMcp\").textContent = \"Copy unavailable — select the address\";\n      }\n    });\n\n    document.getElementById("sendForm").addEventListener("submit", async event => {
      event.preventDefault();
      const input = document.getElementById("messageInput");
      const button = document.getElementById("sendButton");
      const message = input.value.trim();
      if (!displayName || !message) return;

      button.disabled = true;
      button.textContent = "Sending…";
      updated.textContent = "Sending message…";
      updated.style.color = "";

      try {
        const response = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ author: displayName, message })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(result.error || "Server returned " + response.status);
        }
        input.value = "";
        await refresh();
        updated.textContent = "Message sent";
        updated.style.color = "#a7e3b0";
      } catch (error) {
        updated.textContent = "Message failed: " + error.message;
        updated.style.color = "#ff9c9c";
      } finally {
        button.disabled = false;
        button.textContent = "Send";
        input.focus();
      }
    });

    async function refresh() {\n      if (!displayName) return;\n      try {\n        const response = await fetch(\"/api/messages?limit=100\", { cache: \"no-store\" });\n        if (!response.ok) throw new Error(\"Server returned \" + response.status);\n        const data = await response.json();\n        const signature = JSON.stringify(data.messages);\n        if (signature !== lastSignature) {\n          const wasNearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 90;\n          list.replaceChildren();\n          if (!data.messages.length) {\n            const empty = document.createElement(\"div\");\n            empty.className = \"empty\";\n            empty.textContent = \"The chat is empty. Be the first to say HMMMM.\";\n            list.append(empty);\n          } else {\n            for (const item of data.messages) {\n              const bubble = document.createElement(\"article\");\n              bubble.className = \"message\" + (item.author === displayName ? \" mine\" : \"\");\n              const meta = document.createElement(\"div\");\n              meta.className = \"meta\";\n              const author = document.createElement(\"span\");\n              author.className = \"author\";\n              author.textContent = item.author;\n              const time = document.createElement(\"time\");\n              time.className = \"time\";\n              time.dateTime = new Date(item.createdAt).toISOString();\n              time.textContent = new Date(item.createdAt).toLocaleString();\n              const body = document.createElement(\"div\");\n              body.className = \"body\";\n              body.textContent = item.message;\n              meta.append(author, time);\n              bubble.append(meta, body);\n              list.append(bubble);\n            }\n          }\n          lastSignature = signature;\n          if (wasNearBottom) list.scrollTop = list.scrollHeight;\n        }\n        count.textContent = data.messages.length + (data.messages.length === 1 ? \" message\" : \" messages\");\n        updated.textContent = \"Updated \" + new Date().toLocaleTimeString();\n        updated.style.color = \"\";\n      } catch {\n        updated.textContent = \"Connection issue\";\n        updated.style.color = \"#ff9c9c\";\n      }\n    }\n\n    const savedName = localStorage.getItem(\"lavalamp_display_name\");\n    if (savedName) enter(savedName);\n  </script>\n</body>\n</html>";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/" && request.method === "GET") {
      return new Response(chatPage, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });
    }

    if (url.pathname === "/api/messages" && request.method === "GET") {
      const room = env.CHAT_ROOM.get(env.CHAT_ROOM.idFromName("main"));
      const response = await room.fetch(new Request(
        `https://chat-room/messages${url.search}`,
        { method: "GET" }
      ));
      return new Response(response.body, {
        status: response.status,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });
    }

    if (url.pathname === "/api/messages" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
      }
      const author = typeof body.author === "string" ? body.author.trim() : "";
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!author || author.length > 40 || !message || message.length > 4000) {
        return Response.json({ error: "A display name (1–40 characters) and message (1–4000 characters) are required." }, { status: 400 });
      }
      const room = env.CHAT_ROOM.get(env.CHAT_ROOM.idFromName("main"));
      return room.fetch(new Request("https://chat-room/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author, message })
      }));
    }

    if (url.pathname !== "/mcp") {
      return new Response("Not found", { status: 404 });
    }

    // Public no-auth mode for initial integration testing.
    // Anyone who discovers this endpoint can read and post messages.
    const handler = createMcpHandler(() => createServer(env));
    return handler(request, env, ctx);
  }
};

export { ChatRoom };
