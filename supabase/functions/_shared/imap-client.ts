const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Tamaño inicial/crecimiento base del buffer de lectura. */
const READ_BUFFER_BYTES = 16 * 1024;
/** Límite de una línea de protocolo IMAP (RFC 3501). */
const MAX_LINE_BYTES = 64 * 1024;
/** Límite del literal permitido en una respuesta FETCH (25 MB). */
const MAX_LITERAL_BYTES = 25 * 1024 * 1024;
/** Tope duro del buffer para evitar crecimiento desmedido por respuestas inválidas. */
const MAX_BUFFER_BYTES = 32 * 1024 * 1024;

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
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

export class ImapSession {
  private buffer = new Uint8Array(READ_BUFFER_BYTES);
  private start = 0;
  private end = 0;
  private tagNumber = 0;

  constructor(
    private readonly conn: ImapConnection,
    private readonly timeoutMs = 30_000,
  ) {}

  private get pending(): number {
    return this.end - this.start;
  }

  /**
   * Garantiza espacio libre al final del buffer para leer más bytes.
   * Compacta el contenido pendiente o duplica la capacidad (crecimiento
   * amortizado), en lugar de copiar todo el buffer en cada lectura.
   */
  private ensureCapacity(extra: number): void {
    const pending = this.pending;
    const needed = pending + extra;
    if (needed <= this.buffer.length - this.end) return;
    if (needed <= this.buffer.length) {
      this.buffer.copyWithin(0, this.start, this.end);
      this.start = 0;
      this.end = pending;
      return;
    }
    let capacity = this.buffer.length || READ_BUFFER_BYTES;
    while (capacity < needed) capacity *= 2;
    if (capacity > MAX_BUFFER_BYTES) capacity = MAX_BUFFER_BYTES;
    if (capacity < needed) {
      throw new Error("Buffer de respuesta IMAP excede el límite permitido");
    }
    const next = new Uint8Array(capacity);
    next.set(this.buffer.subarray(this.start, this.end));
    this.buffer = next;
    this.start = 0;
    this.end = pending;
  }

  /** Libera memoria cuando no quedan bytes pendientes tras un literal grande. */
  private compactIfEmpty(): void {
    if (this.start !== this.end) return;
    this.start = 0;
    this.end = 0;
    if (this.buffer.length > 1024 * 1024) {
      this.buffer = new Uint8Array(READ_BUFFER_BYTES);
    }
  }

  private async readMore(): Promise<void> {
    this.ensureCapacity(READ_BUFFER_BYTES);
    const view = this.buffer.subarray(this.end);
    const size = await withTimeout(
      this.conn.read(view),
      this.timeoutMs,
      "Timeout leyendo respuesta IMAP",
    );
    if (size === null) throw new Error("El servidor IMAP cerró la conexión");
    if (size <= 0) throw new Error("El servidor IMAP no devolvió datos");
    this.end += size;
  }

  private async readLine(): Promise<string> {
    while (true) {
      for (let i = this.start; i + 1 < this.end; i++) {
        if (this.buffer[i] === 13 && this.buffer[i + 1] === 10) {
          const lineBytes = this.buffer.subarray(this.start, i);
          if (lineBytes.length > MAX_LINE_BYTES) throw new Error("Línea IMAP demasiado larga");
          const line = decoder.decode(lineBytes);
          this.start = i + 2;
          this.compactIfEmpty();
          return line;
        }
      }
      if (this.pending > MAX_LINE_BYTES) throw new Error("Línea IMAP demasiado larga");
      await this.readMore();
    }
  }

  private async readBytes(length: number): Promise<Uint8Array> {
    if (length < 0 || length > MAX_LITERAL_BYTES) {
      throw new Error("Literal IMAP excede el límite permitido");
    }
    while (this.pending < length) await this.readMore();
    const result = this.buffer.slice(this.start, this.start + length);
    this.start += length;
    this.compactIfEmpty();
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
   * Consulta el tamaño RFC822 del mensaje SIN descargar el cuerpo. Permite
   * rechazar mensajes que exceden el límite antes de reservar memoria para el
   * literal completo. Devuelve null si el servidor no informa el tamaño.
   */
  async fetchSize(uid: bigint): Promise<number | null> {
    const lines = await this.command(`UID FETCH ${uid.toString()} (RFC822.SIZE)`);
    for (const line of lines) {
      const match = line.match(/RFC822\.SIZE\s+(\d+)/i);
      if (match) return Number(match[1]);
    }
    return null;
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
