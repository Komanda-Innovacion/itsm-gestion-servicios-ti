import * as XLSX from "xlsx";
import mammoth from "mammoth";
import type { QuizQuestionInput, QuizQuestionType } from "@/types/quiz";

export interface ImportResult {
  questions: QuizQuestionInput[];
  errors: string[];
  total: number;
}

const DEFAULT_POINTS = 1000;
const DEFAULT_TIME_LIMIT: number | null = null;

function makeQuestion(
  questionText: string,
  options: string[],
  correctIndex: number,
  questionType: QuizQuestionType = "multiple_choice",
  points: number = DEFAULT_POINTS,
  timeLimit: number | null = DEFAULT_TIME_LIMIT,
): QuizQuestionInput {
  const filteredOptions = options.filter((o) => o.trim().length > 0);
  return {
    question_text: questionText.trim(),
    question_type: questionType,
    image_url: null,
    order_index: 0,
    points,
    time_limit: timeLimit,
    options: filteredOptions.map((text, idx) => ({
      option_text: text.trim(),
      is_correct: idx === correctIndex,
      order_index: idx,
    })),
  };
}

function parseMarkdownBlocks(content: string): ImportResult {
  const questions: QuizQuestionInput[] = [];
  const errors: string[] = [];

  // Split by double newline or by lines starting with question markers
  // Support both ## / # headings and plain text questions
  const blocks = content
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  for (const block of blocks) {
    if (!block) continue;

    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) continue;

    // Find the question line - could be # heading, or first non-empty line
    let questionText = "";
    let startIdx = 0;

    // Look for first line that looks like a question (has ? or is long enough)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith("# ")) {
        questionText = line.slice(2).trim();
        startIdx = i + 1;
        break;
      }
      if (line.startsWith("## ")) {
        questionText = line.slice(3).trim();
        startIdx = i + 1;
        break;
      }
      // If no heading, assume first non-empty line is question if it looks like one
      if (line.includes("?") || line.length > 15) {
        questionText = line;
        startIdx = i + 1;
        break;
      }
    }

    if (!questionText || questionText.length < 3) {
      // Try to use first line as fallback
      const fallback = lines[0].replace(/^[#]+\s*/, "").trim();
      if (fallback.length >= 3) {
        questionText = fallback;
        startIdx = 1;
      } else {
        errors.push(`Bloque sin pregunta válida: "${lines[0].slice(0, 50)}..."`);
        continue;
      }
    }

    // Parse options - support multiple formats:
    // 1. 1. Option A
    // 2. A) Option A
    // 3. A. Option A
    // 4. - Option A
    // 5. * Option A (but this might be correct marker)
    const optionLines: string[] = [];
    let correctIndex = 0;
    let foundCorrectMarker = false;

    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i];

      // Check for correct answer markers: *text, >text, -text, [x] text, ✓ text
      if (/^[*>\-✓]\s+/.test(line) || /^\[[xX]\]\s+/.test(line)) {
        const markerContent = line
          .replace(/^[*>\-✓]\s+/, "")
          .replace(/^\[[xX]\]\s+/, "")
          .trim();
        if (markerContent) {
          // Find this option in existing options
          const idx = optionLines.findIndex((o) => o.toLowerCase() === markerContent.toLowerCase());
          if (idx >= 0) correctIndex = idx;
          else {
            // If not found, add as new option and mark as correct
            optionLines.push(markerContent);
            correctIndex = optionLines.length - 1;
          }
          foundCorrectMarker = true;
          continue;
        }
      }

      // Check for lettered options: A) Option, B) Option, A. Option, B. Option
      const letterMatch = line.match(/^([A-Da-d])[).]\s+(.+)$/);
      if (letterMatch) {
        optionLines.push(letterMatch[2].trim());
        continue;
      }

      // Check for numbered options: 1. Option, 2. Option
      const numberMatch = line.match(/^([1-9])\.\s+(.+)$/);
      if (numberMatch) {
        optionLines.push(numberMatch[2].trim());
        continue;
      }

      // Check for bullet options: - Option, * Option (but not correct markers)
      if (/^[-*]\s+/.test(line) && !/^[*]\s+/.test(line)) {
        optionLines.push(line.replace(/^[-*]\s+/, "").trim());
        continue;
      }

      // If line looks like option text (not a question), add it
      if (line.length > 0 && !line.includes("?") && i > startIdx) {
        optionLines.push(line);
      }
    }

    if (optionLines.length < 2) {
      errors.push(`Pregunta sin suficientes opciones: "${questionText.slice(0, 40)}"`);
      continue;
    }

    questions.push(makeQuestion(questionText, optionLines, correctIndex));
  }

  return { questions, errors, total: blocks.length };
}

function parseCSVContent(content: string): ImportResult {
  const questions: QuizQuestionInput[] = [];
  const errors: string[] = [];
  const rows = content.split("\n").filter((r) => r.trim());

  if (rows.length < 2) {
    return {
      questions,
      errors: ["El archivo CSV debe tener encabezado y al menos una pregunta."],
      total: 0,
    };
  }

  const header = rows[0]
    .toLowerCase()
    .split(",")
    .map((h) => h.trim());
  const questionIdx = header.findIndex(
    (h) => h.includes("pregunta") || h.includes("question") || h === "texto",
  );
  const typeIdx = header.findIndex((h) => h.includes("tipo") || h.includes("type"));
  const optsIdx = header.slice(0, 4).map((_, i) => i);
  const correctIdx = header.findIndex(
    (h) => h.includes("correct") || h.includes("correcta") || h.includes("respuesta"),
  );
  const pointsIdx = header.findIndex((h) => h.includes("puntos") || h.includes("points"));
  const timeIdx = header.findIndex(
    (h) => h.includes("tiempo") || h.includes("time") || h.includes("seg"),
  );

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i].split(",").map((c) => c.trim());
    if (cols.length < 2) continue;

    const questionText = cols[questionIdx >= 0 ? questionIdx : 0] || "";
    if (questionText.length < 3) {
      errors.push(`Fila ${i + 1}: texto de pregunta vacío o muy corto.`);
      continue;
    }

    const questionType: QuizQuestionType =
      typeIdx >= 0 && cols[typeIdx]?.toLowerCase().includes("true")
        ? "true_false"
        : "multiple_choice";

    const optionCols = [0, 1, 2, 3].map((j) => cols[j] || "").filter(Boolean);
    if (optionCols.length < 2) {
      errors.push(`Fila ${i + 1}: se necesitan al menos 2 opciones.`);
      continue;
    }

    let correct = 0;
    if (correctIdx >= 0) {
      const val = parseInt(cols[correctIdx], 10);
      if (!isNaN(val) && val >= 0 && val < optionCols.length) {
        correct = val;
      }
    }

    const points = pointsIdx >= 0 ? parseInt(cols[pointsIdx], 10) : DEFAULT_POINTS;
    const timeLimit = timeIdx >= 0 ? parseInt(cols[timeIdx], 10) : DEFAULT_TIME_LIMIT;

    questions.push(
      makeQuestion(
        questionText,
        optionCols,
        correct,
        questionType,
        points || DEFAULT_POINTS,
        isNaN(timeLimit) ? DEFAULT_TIME_LIMIT : timeLimit,
      ),
    );
  }

  return { questions, errors, total: rows.length - 1 };
}

function parseXLSContent(buffer: ArrayBuffer): ImportResult {
  const questions: QuizQuestionInput[] = [];
  const errors: string[] = [];

  try {
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows: string[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });

    if (rows.length < 2) {
      return {
        questions,
        errors: ["El archivo debe tener encabezado y al menos una pregunta."],
        total: 0,
      };
    }

    const header = (rows[0] as string[]).map((h) => String(h).toLowerCase().trim());
    const questionIdx = header.findIndex(
      (h) => h.includes("pregunta") || h.includes("question") || h === "texto",
    );
    const typeIdx = header.findIndex((h) => h.includes("tipo") || h.includes("type"));
    const correctIdx = header.findIndex(
      (h) => h.includes("correct") || h.includes("correcta") || h.includes("respuesta"),
    );
    const pointsIdx = header.findIndex((h) => h.includes("puntos") || h.includes("points"));
    const timeIdx = header.findIndex(
      (h) => h.includes("tiempo") || h.includes("time") || h.includes("seg"),
    );

    for (let i = 1; i < rows.length; i++) {
      const cols = (rows[i] as string[]).map((c) => String(c).trim());
      if (cols.length < 2 || !cols.some((c) => c.length > 0)) continue;

      const questionText = cols[questionIdx >= 0 ? questionIdx : 0] || "";
      if (questionText.length < 3) continue;

      const questionType: QuizQuestionType =
        typeIdx >= 0 && cols[typeIdx]?.toLowerCase().includes("true")
          ? "true_false"
          : "multiple_choice";

      const optionCols = [0, 1, 2, 3].map((j) => cols[j] || "").filter(Boolean);
      if (optionCols.length < 2) {
        errors.push(`Fila ${i + 1}: se necesitan al menos 2 opciones.`);
        continue;
      }

      let correct = 0;
      if (correctIdx >= 0) {
        const val = parseInt(cols[correctIdx], 10);
        if (!isNaN(val) && val >= 0 && val < optionCols.length) correct = val;
      }

      const points = pointsIdx >= 0 ? parseInt(cols[pointsIdx], 10) : DEFAULT_POINTS;
      const timeLimit = timeIdx >= 0 ? parseInt(cols[timeIdx], 10) : DEFAULT_TIME_LIMIT;

      questions.push(
        makeQuestion(
          questionText,
          optionCols,
          correct,
          questionType,
          points || DEFAULT_POINTS,
          isNaN(timeLimit) ? DEFAULT_TIME_LIMIT : timeLimit,
        ),
      );
    }
  } catch (e) {
    return {
      questions: [],
      errors: [`Error al leer archivo Excel: ${e instanceof Error ? e.message : "desconocido"}`],
      total: 0,
    };
  }

  return { questions, errors, total: questions.length + errors.length };
}

async function parseDOCXContent(buffer: ArrayBuffer): Promise<ImportResult> {
  try {
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return parseMarkdownBlocks(result.value);
  } catch (e) {
    return {
      questions: [],
      errors: [`Error al leer archivo DOCX: ${e instanceof Error ? e.message : "desconocido"}`],
      total: 0,
    };
  }
}

function parseMarkdownText(content: string): ImportResult {
  return parseMarkdownBlocks(content);
}

export async function parseQuizFile(file: File): Promise<ImportResult> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

  try {
    if (ext === "csv") {
      const text = await file.text();
      return parseCSVContent(text);
    }

    if (ext === "xls" || ext === "xlsx") {
      const buffer = await file.arrayBuffer();
      return parseXLSContent(buffer);
    }

    if (ext === "docx") {
      const buffer = await file.arrayBuffer();
      return await parseDOCXContent(buffer);
    }

    if (ext === "md" || ext === "txt" || ext === "doc") {
      const text = await file.text();
      return parseMarkdownText(text);
    }

    return {
      questions: [],
      errors: [`Formato no soportado: .${ext}. Usa CSV, XLSX, DOCX, MD o TXT.`],
      total: 0,
    };
  } catch (e) {
    return {
      questions: [],
      errors: [`Error al procesar el archivo: ${e instanceof Error ? e.message : "desconocido"}`],
      total: 0,
    };
  }
}

export const SUPPORTED_FORMATS = [
  {
    ext: "csv",
    label: "CSV",
    desc: "question, option_a, option_b, option_c, option_d, correct_index",
  },
  { ext: "xlsx", label: "Excel", desc: "Mismas columnas que CSV" },
  { ext: "xls", label: "Excel 97-2003", desc: "Mismas columnas que CSV" },
  {
    ext: "docx",
    label: "Word",
    desc: "Formato markdown (# Pregunta, 1. Opción, *Opción correcta)",
  },
  { ext: "md", label: "Markdown", desc: "Igual que DOCX" },
  {
    ext: "txt",
    label: "Texto",
    desc: "Formato markdown (# Pregunta, 1. Opción, *Opción correcta)",
  },
  { ext: "doc", label: "Word 97-2003", desc: "Se convierte a texto, luego markdown" },
];
