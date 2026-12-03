import { DurableObject } from "cloudflare:workers";

export class ChatRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);

    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          author TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at INTEGER NOT NULL
        )
      `);
    });
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/send" && request.method === "POST") {
      let body;

      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
      }

      const author = typeof body.author === "string" ? body.author.trim() : "";
      const message = typeof body.message === "string" ? body.message.trim() : "";

      if (!author || author.length > 40) {
        return Response.json({ error: "Author must be between 1 and 40 characters." }, { status: 400 });
      }

      if (!message || message.length > 4000) {
        return Response.json({ error: "Message must be between 1 and 4000 characters." }, { status: 400 });
      }

      const createdAt = Date.now();
      this.ctx.storage.sql.exec(
        "INSERT INTO messages (author, message, created_at) VALUES (?, ?, ?)",
        author,
        message,
        createdAt
      );

      this.ctx.storage.sql.exec(
        "DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY id DESC LIMIT 100)"
      );

      const row = this.ctx.storage.sql
        .exec("SELECT id, author, message, created_at FROM messages ORDER BY id DESC LIMIT 1")
        .toArray()[0];

      return Response.json({
        id: row.id,
        author: row.author,
        message: row.message,
        createdAt: row.created_at
      });
    }

    if (url.pathname === "/messages" && request.method === "GET") {
      const requestedLimit = Number(url.searchParams.get("limit") ?? 30);
      const limit = Number.isInteger(requestedLimit)
        ? Math.max(1, Math.min(requestedLimit, 100))
        : 30;

      const messages = this.ctx.storage.sql
        .exec(
          "SELECT id, author, message, created_at FROM messages ORDER BY id DESC LIMIT ?",
          limit
        )
        .toArray()
        .reverse()
        .map((row) => ({
          id: row.id,
          author: row.author,
          message: row.message,
          createdAt: row.created_at
        }));

      return Response.json({ messages });
    }

    return new Response("Not found", { status: 404 });
  }
}
