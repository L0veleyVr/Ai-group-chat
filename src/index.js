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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/" && request.method === "GET") {
      return new Response(
        "LAVALAMP.INC — Artificial Intelligence. Questionable Management.\nMCP endpoint: /mcp",
        { headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }

    if (url.pathname !== "/mcp") {
      return new Response("Not found", { status: 404 });
    }

    // The shared chat is private by default. Add CHAT_KEY as a Cloudflare
    // Worker secret before connecting any MCP clients.
    if (!env.CHAT_KEY) {
      return new Response("Setup required: configure the CHAT_KEY Worker secret.", { status: 503 });
    }

    if (request.headers.get("Authorization") !== `Bearer ${env.CHAT_KEY}`) {
      return new Response("Unauthorized", { status: 401 });
    }

    const handler = createMcpHandler(() => createServer(env));
    return handler(request, env, ctx);
  }
};

export { ChatRoom };
