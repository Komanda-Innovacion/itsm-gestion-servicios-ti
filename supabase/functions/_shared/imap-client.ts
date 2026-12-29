const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface ImapConnection {
  read(buffer: Uint8Array): Promise<number | null>;
  write(data: Uint8Array): Promise<number>;
  close(): void;
}

export interface ImapMailboxState {
  exists: number;
  uidValidity: bigint;
  uidNext: bigint;
}

export interface ImapFetchedMessage {
  uid: bigint;
  raw: Uint8Array;
}

function quoteImap(value: string): string {
  if (/[\r\n\0]/.test(value)) throw new Error("Formato de credencial IMAP inválido");
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]);
}

export class ImapSession {
  private buffer = new Uint8Array(0);
  private tagNumber = 0;

  constructor(
    private readonly conn: ImapConnection,
    private readonly timeoutMs = 30_000,
  ) {}

  private async readMore(): Promise<void> {
    const chunk = new Uint8Array(16 * 1024);
    const size = await this.conn.read(chunk);
    if (size === null) throw new Error("El servidor IMAP cerró la conexión");
    const next = new Uint8Array(this.buffer.length + size);
    next.set(this.buffer);
    next.set(chunk.subarray(0, size), this.buffer.length);
    this.buffer = next;
  }

  private async readLine(): Promise<string> {
    while (true) {
      for (let i = 0; i + 1 < this.buffer.length; i++) {
        if (this.buffer[i] === 13 && this.buffer[i + 1] === 10) {
          const line = decoder.decode(this.buffer.subarray(0, i));
          this.buffer = this.buffer.slice(i + 2);
          if (line.length > 64 * 1024) throw new Error("Línea IMAP demasiado larga");
          return line;
        }
      }
      if (this.buffer.length > 64 * 1024) throw new Error("Línea IMAP demasiado larga");
      await this.readMore();
    }
  }

  private async readBytes(length: number): Promise<Uint8Array> {
    if (length < 0 || length > 25 * 1024 * 1024) {
      throw new Error("Literal IMAP excede el límite permitido");
    }
    while (this.buffer.length < length) await this.readMore();
    const result = this.buffer.slice(0, length);
    this.buffer = this.buffer.slice(length);
    return result;
  }

  private nextTag(): string {
    this.tagNumber += 1;
    return `A${String(this.tagNumber).padStart(4, "0")}`;
  }

  private async send(tag: string, command: string): Promise<void> {
    await withTimeout(
      this.conn.write(encoder.encode(`${tag} ${command}\r\n`)),
      this.timeoutMs,
      "Timeout al enviar comando IMAP",
    );
  }

  async greeting(): Promise<string> {
    return withTimeout(this.readLine(), this.timeoutMs, "Timeout en saludo IMAP");
  }

  async command(command: string): Promise<string[]> {
    const tag = this.nextTag();
    await this.send(tag, command);
    const lines: string[] = [];
    while (true) {
      const line = await withTimeout(this.readLine(), this.timeoutMs, "Timeout en respuesta IMAP");
      lines.push(line);
      if (line.startsWith(`${tag} `)) {
        if (!new RegExp(`^${tag} OK(?:\\s|$)`, "i").test(line)) {
          throw new Error(`Comando IMAP rechazado: ${command.split(" ")[0]}`);
        }
        return lines;
      }
    }
  }

  async login(username: string, password: string): Promise<void> {
    await this.command(`LOGIN ${quoteImap(username)} ${quoteImap(password)}`);
  }

  async capability(): Promise<string[]> {
    const lines = await this.command("CAPABILITY");
    return lines
      .filter((line) => line.startsWith("* CAPABILITY "))
      .flatMap((line) => line.slice("* CAPABILITY ".length).split(/\s+/))
      .map((value) => value.toUpperCase());
  }

  async examine(mailbox: string): Promise<ImapMailboxState> {
    const lines = await this.command(`EXAMINE ${quoteImap(mailbox)}`);
    const exists = Number(lines.find((line) => /^\* \d+ EXISTS$/i.test(line))?.match(/\d+/)?.[0] || 0);
    const uidValidity = lines
      .map((line) => line.match(/\[UIDVALIDITY\s+(\d+)\]/i)?.[1])
      .find(Boolean);
    const uidNext = lines
      .map((line) => line.match(/\[UIDNEXT\s+(\d+)\]/i)?.[1])
      .find(Boolean);
    if (!uidValidity || !uidNext) throw new Error("EXAMINE no devolvió UIDVALIDITY/UIDNEXT");
    return { exists, uidValidity: BigInt(uidValidity), uidNext: BigInt(uidNext) };
  }

  async searchUid(criteria: string): Promise<bigint[]> {
    const lines = await this.command(`UID SEARCH ${criteria}`);
    const line = lines.find((value) => /^\* SEARCH(?:\s|$)/i.test(value));
    if (!line) return [];
    return line
      .replace(/^\* SEARCH\s*/i, "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((value) => BigInt(value));
  }

  /**
   * BODY.PEEK[] devuelve un literal. Nunca usa BODY[] ni STORE, por lo que no
   * marca el mensaje como leído.
   */
  async fetchPeek(uid: bigint): Promise<ImapFetchedMessage> {
    const tag = this.nextTag();
    await this.send(tag, `UID FETCH ${uid.toString()} (UID BODY.PEEK[])`);
    let raw: Uint8Array | null = null;
    let seenUid = uid;
    while (true) {
      const line = await withTimeout(this.readLine(), this.timeoutMs, "Timeout al descargar correo IMAP");
      const literal = line.match(/\{(\d+)\}$/)?.[1];
      const responseUid = line.match(/(?:^|\s)UID\s+(\d+)(?:\s|$)/i)?.[1];
      if (responseUid) seenUid = BigInt(responseUid);
      if (literal) {
        raw = await this.readBytes(Number(literal));
        const trailing = await this.readLine();
        if (trailing && trailing !== ")") {
          // El parser no depende de la forma exacta del cierre FETCH.
        }
      }
      if (line.startsWith(`${tag} `)) {
        if (!new RegExp(`^${tag} OK(?:\\s|$)`, "i").test(line)) {
          throw new Error("UID FETCH rechazado por el servidor IMAP");
        }
        break;
      }
    }
    if (!raw) throw new Error("UID FETCH no devolvió BODY.PEEK[]");
    return { uid: seenUid, raw };
  }

  async logout(): Promise<void> {
    try {
      await this.command("LOGOUT");
    } catch {
      // El cierre de transporte en finally es la última garantía.
    }
  }

  close(): void {
    try { this.conn.close(); } catch { /* conexión ya cerrada */ }
  }
}

export function createImapSession(
  conn: ImapConnection,
  timeoutMs = 30_000,
): ImapSession {
  return new ImapSession(conn, timeoutMs);
}

export async function connectImap(
  host: string,
  port: number,
  username: string,
  password: string,
  timeoutMs = 30_000,
): Promise<ImapSession> {
  const conn = await withTimeout(
    Deno.connectTls({ hostname: host, port }) as Promise<ImapConnection>,
    timeoutMs,
    "Timeout conectando con IMAP",
  );
  const session = createImapSession(conn, timeoutMs);
  try {
    const greeting = await session.greeting();
    if (!/^\* OK(?:\s|$)/i.test(greeting)) throw new Error("Saludo IMAP inesperado");
    await session.capability();
    await session.login(username, password);
    return session;
  } catch (error) {
    session.close();
    throw error;
  }
}
