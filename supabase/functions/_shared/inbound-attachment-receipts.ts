import { sanitizeAttachmentName } from "./imap-limits.ts";

export type InboundAttachmentReceiptStatus =
  | "pending"
  | "uploaded"
  | "metadata_saved"
  | "error";

export interface AttachmentReceiptView {
  message_id: string;
  storage_path: string;
  status: InboundAttachmentReceiptStatus;
}

export interface StorageObjectView {
  path: string;
}

export interface AttachmentDiagnostic {
  path: string;
  issue: "receipt_sin_objeto" | "receipt_pendiente" | "objeto_sin_receipt";
}

async function sha256Hex(value: Uint8Array): Promise<string> {
  const copy = new Uint8Array(value.byteLength);
  copy.set(value);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * La clave no depende del instante de ejecución. Así, IMAP y un reintento del
 * mismo mensaje apuntan al mismo receipt y a la misma ruta de Storage.
 */
export async function buildAttachmentKey(
  messageId: string,
  index: number,
  fileName: string,
  contentType: string,
  bytes: Uint8Array,
): Promise<string> {
  const contentHash = await sha256Hex(bytes);
  return sha256Hex(
    new TextEncoder().encode(
      `${messageId}\n${index}\n${fileName}\n${contentType}\n${bytes.length}\n${contentHash}`,
    ),
  );
}

export function buildAttachmentStoragePath(
  ticketId: string,
  attachmentKey: string,
  fileName: string,
): string {
  return `tickets/${ticketId}/inbound-${attachmentKey.slice(0, 32)}-${sanitizeAttachmentName(fileName)}`;
}

export function diagnoseAttachmentStorage(
  receipts: AttachmentReceiptView[],
  storageObjects: StorageObjectView[],
): AttachmentDiagnostic[] {
  const objectPaths = new Set(storageObjects.map((object) => object.path));
  const receiptPaths = new Set(receipts.map((receipt) => receipt.storage_path));
  const diagnostics: AttachmentDiagnostic[] = [];

  for (const receipt of receipts) {
    if (!objectPaths.has(receipt.storage_path)) {
      diagnostics.push({ path: receipt.storage_path, issue: "receipt_sin_objeto" });
    } else if (receipt.status !== "metadata_saved") {
      diagnostics.push({ path: receipt.storage_path, issue: "receipt_pendiente" });
    }
  }

  for (const object of storageObjects) {
    if (!receiptPaths.has(object.path)) {
      diagnostics.push({ path: object.path, issue: "objeto_sin_receipt" });
    }
  }

  return diagnostics;
}

export function buildImapInboundIdentity(
  messageId: string | null,
  mailbox: string,
  uidValidity: number,
  uid: number,
): string {
  return (messageId || `imap:${mailbox}:${uidValidity}:${uid}`).toLowerCase();
}
