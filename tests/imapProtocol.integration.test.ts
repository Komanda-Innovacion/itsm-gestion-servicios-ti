import { describe, expect, it } from "vite-plus/test";
import {
  createImapSession,
  type ImapConnection,
} from "../supabase/functions/_shared/imap-client";

const encoder = new TextEncoder();

function concat(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

class SimulatedImapConnection implements ImapConnection {
  private response = encoder.encode("* OK Simulated IMAP\r\n");
  private closed = false;
  readonly commands: string[] = [];

  constructor(
    private readonly rawMessage: Uint8Array,
    greeting = "* OK Simulated IMAP\r\n",
    private readonly stallFetchBody = false,
  ) {
    this.response = encoder.encode(greeting);
  }

  read(buffer: Uint8Array): Promise<number | null> {
    if (this.closed) return Promise.resolve(null);
    if (this.response.length === 0) return new Promise(() => undefined);
    const size = Math.min(buffer.length, this.response.length);
    buffer.set(this.response.slice(0, size));
    this.response = this.response.slice(size);
    return Promise.resolve(size);
  }

  write(data: Uint8Array): Promise<number> {
    const command = new TextDecoder().decode(data).trim();
    this.commands.push(command);
    const tag = command.split(" ", 1)[0];
    const upper = command.toUpperCase();
    let response = `${tag} OK\r\n`;

    if (upper.includes("CAPABILITY")) {
      response = `* CAPABILITY IMAP4rev1 UID STARTTLS\r\n${tag} OK\r\n`;
    } else if (upper.includes("EXAMINE")) {
      response = `* 2 EXISTS\r\n* OK [UIDVALIDITY 777] estado\r\n* OK [UIDNEXT 12] estado\r\n${tag} OK\r\n`;
    } else if (upper.includes("UID SEARCH")) {
      response = "* SEARCH 10 11\r\n" + `${tag} OK\r\n`;
    } else if (upper.includes("UID FETCH") && upper.includes("RFC822.SIZE")) {
      response = `* 10 FETCH (UID 10 RFC822.SIZE ${this.rawMessage.length})\r\n${tag} OK\r\n`;
    } else if (upper.includes("UID FETCH")) {
      if (this.stallFetchBody) {
        this.response = encoder.encode(`* 10 FETCH (UID 10 BODY.PEEK[] {100000}\r\n`);
        return Promise.resolve(data.length);
      }
      response = `* 10 FETCH (UID 10 BODY.PEEK[] {${this.rawMessage.length}}\r\n`;
      this.response = concat(encoder.encode(response), this.rawMessage, encoder.encode(`)\r\n${tag} OK\r\n`));
      return Promise.resolve(data.length);
    } else if (upper.includes("LOGOUT")) {
      response = `* BYE cierre\r\n${tag} OK\r\n`;
    }

    this.response = concat(this.response, encoder.encode(response));
    return Promise.resolve(data.length);
  }

  close(): void {
    this.closed = true;
  }
}

describe("integración IMAP simulada", () => {
  it("ejecuta TLS-adapter, autenticación, EXAMINE, SEARCH, FETCH PEEK y LOGOUT", async () => {
    const raw = encoder.encode([
      "From: ana@example.com",
      "Message-ID: <simulado@example.com>",
      "Content-Type: text/plain",
      "",
      "Mensaje simulado.",
    ].join("\r\n"));
    const connection = new SimulatedImapConnection(raw);
    const session = createImapSession(connection, 100);

    expect((await session.greeting()).startsWith("* OK")).toBe(true);
    await session.capability();
    await session.login("usuario", "secreto");
    await expect(session.examine("INBOX")).resolves.toMatchObject({
      exists: 2,
      uidValidity: 777n,
      uidNext: 12n,
    });
    await expect(session.searchUid("UID 10:*")).resolves.toEqual([10n, 11n]);
    await expect(session.fetchSize(10n)).resolves.toBe(raw.length);
    await expect(session.fetchPeek(10n)).resolves.toMatchObject({ uid: 10n, raw });
    await session.logout();
    session.close();

    const commands = connection.commands.map((command) => command.toUpperCase());
    expect(commands.some((command) => /\bSTORE\b|\bMOVE\b|\bCOPY\b|\bEXPUNGE\b/.test(command))).toBe(false);
    expect(commands).toEqual(expect.arrayContaining([
      expect.stringContaining("LOGIN"),
      expect.stringContaining("EXAMINE"),
      expect.stringContaining("UID SEARCH"),
      expect.stringContaining("UID FETCH 10 (RFC822.SIZE)"),
      expect.stringContaining("UID FETCH 10 (UID BODY.PEEK[])"),
      expect.stringContaining("LOGOUT"),
    ]));
  });

  it("descarga literales grandes sin corromper bytes ni agotar memoria", async () => {
    const raw = new Uint8Array(512 * 1024);
    for (let i = 0; i < raw.length; i++) raw[i] = i % 251;
    const connection = new SimulatedImapConnection(raw);
    const session = createImapSession(connection, 1000);
    const fetched = await session.fetchPeek(10n);
    expect(fetched.raw.length).toBe(raw.length);
    expect(fetched.raw[0]).toBe(raw[0]);
    expect(fetched.raw[raw.length - 1]).toBe(raw[raw.length - 1]);
    session.close();
  });

  it("corta la descarga por timeout si el servidor se estanca a mitad del literal", async () => {
    const connection = new SimulatedImapConnection(new Uint8Array(), "* OK Simulated IMAP\r\n", true);
    const session = createImapSession(connection, 20);
    await expect(session.fetchPeek(10n)).rejects.toThrow("Timeout leyendo respuesta IMAP");
    session.close();
  });

  it("rechaza un saludo malformado y permite reconectar con UIDVALIDITY distinta", async () => {
    const badConnection = new SimulatedImapConnection(new Uint8Array(), "");
    const badSession = createImapSession(badConnection, 5);
    await expect(badSession.greeting()).rejects.toThrow("Timeout");

    const connection = new SimulatedImapConnection(encoder.encode("correo"));
    const session = createImapSession(connection, 100);
    await expect(session.greeting()).resolves.toContain("* OK");
    await expect(session.examine("INBOX")).resolves.toMatchObject({ uidValidity: 777n });
    connection.close();
  });
});
