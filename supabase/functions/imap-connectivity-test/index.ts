// Read-only IMAP connectivity diagnostic. Does not fetch, mark, move, or delete mail.
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function quoteImap(value: string): string {
  if (/[\r\n\0]/.test(value)) throw new Error("Invalid IMAP credential format");
  return '"' + value.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

class ImapReader {
  private buffer = "";
  constructor(private conn: Deno.Conn) {}

  async line(): Promise<string> {
    while (true) {
      const end = this.buffer.indexOf("\r\n");
      if (end >= 0) {
        const line = this.buffer.slice(0, end);
        this.buffer = this.buffer.slice(end + 2);
        return line;
      }
      const chunk = new Uint8Array(4096);
      const n = await this.conn.read(chunk);
      if (n === null) throw new Error("IMAP server closed the connection");
      this.buffer += decoder.decode(chunk.subarray(0, n), { stream: true });
      if (this.buffer.length > 65536) throw new Error("IMAP response line exceeded limit");
    }
  }

  async command(tag: string, command: string): Promise<string[]> {
    await this.conn.write(encoder.encode(`${tag} ${command}\r\n`));
    const lines: string[] = [];
    for (let i = 0; i < 200; i++) {
      const line = await this.line();
      lines.push(line);
      if (line.startsWith(tag + " ")) {
        if (!/^\S+ OK(?:\s|$)/i.test(line)) throw new Error("IMAP command rejected");
        return lines;
      }
    }
    throw new Error("Too many IMAP response lines");
  }
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return Response.json({ ok: false, error: "Method not allowed" }, { status: 405 });
  }

  const host = Deno.env.get("IMAP_HOST") || "mail.komanda.mx";
  const port = Number(Deno.env.get("IMAP_PORT") || "993");
  const username = Deno.env.get("IMAP_USERNAME");
  const password = Deno.env.get("IMAP_PASSWORD");

  if (!username || !password || !Number.isInteger(port) || port < 1 || port > 65535) {
    return Response.json({
      ok: false,
      stage: "configuration",
      error: "Required IMAP secrets are missing or invalid",
    }, { status: 500 });
  }

  let conn: Deno.TlsConn | undefined;
  let stage = "connect";
  try {
    conn = await Deno.connectTls({ hostname: host, port });
    const imap = new ImapReader(conn);
    const greeting = await imap.line();
    if (!/^\* OK(?:\s|$)/i.test(greeting)) throw new Error("Unexpected IMAP greeting");

    stage = "capability";
    await imap.command("A001", "CAPABILITY");

    stage = "authentication";
    await imap.command("A002", `LOGIN ${quoteImap(username)} ${quoteImap(password)}`);

    stage = "read_only_inbox_check";
    const examine = await imap.command("A003", 'EXAMINE "INBOX"');
    const exists = examine.find((line) => /^\* \d+ EXISTS$/i.test(line)) || null;
    const uidValidity = examine.find((line) => /^\* OK \[UIDVALIDITY \d+\]/i.test(line)) || null;

    stage = "logout";
    await imap.command("A004", "LOGOUT");

    return Response.json({
      ok: true,
      host,
      port,
      tls: true,
      authenticated: true,
      inboxOpenedReadOnly: true,
      inboxExistsResponse: exists,
      uidValidityResponse: uidValidity,
      note: "No messages were fetched or modified. No flags, folders, or message contents were changed.",
    });
  } catch (_error) {
    return Response.json({
      ok: false,
      stage,
      host,
      port,
      error: "IMAP diagnostic failed at the reported stage. Check server logs and IMAP configuration.",
    }, { status: 502 });
  } finally {
    try { conn?.close(); } catch { /* connection may already be closed */ }
  }
});
