import { supabase } from "@/integrations/supabase/client";

const SPANISH_STOPWORDS = new Set([
  "para",
  "con",
  "por",
  "las",
  "los",
  "que",
  "del",
  "una",
  "como",
  "mas",
  "pero",
  "esta",
  "este",
  "ello",
  "ella",
  "ante",
  "segun",
  "durante",
  "mediante",
  "excepto",
  "salvo",
  "incluso",
  "se",
  "sus",
  "han",
  "has",
  "sea",
  "era",
  "fue",
  "son",
  "sido",
  "todo",
  "tiene",
  "cada",
  "muy",
  "asi",
  "aun",
  "sin",
  "entre",
  "cuando",
  "donde",
  "quien",
  "cual",
  "tanto",
  "poco",
  "mucho",
  "gran",
  "este",
  "esta",
  "eso",
  "esa",
  "ser",
]);

function spanishStemmer(word: string): string {
  if (word.length < 4) return word;
  let w = word;
  if (w.endsWith("mente")) w = w.slice(0, -5);
  if (w.endsWith("mientos") || w.endsWith("miento")) w = w.slice(0, -7);
  if (w.endsWith("ciones") || w.endsWith("ción")) w = w.slice(0, -5) + "cion";
  if (w.endsWith("zcas") || w.endsWith("zca")) w = w.slice(0, -4) + "zc";
  if (w.endsWith("anzas") || w.endsWith("anza")) w = w.slice(0, -5);
  if (w.endsWith("eces") || w.endsWith("ez"))
    w = w.slice(0, -4) + (w.endsWith("eces") ? "ez" : "z");
  if (w.endsWith("ando") || w.endsWith("endo") || w.endsWith("iendo")) w = w.slice(0, -4);
  if (w.endsWith("arse") || w.endsWith("erse") || w.endsWith("irse")) w = w.slice(0, -4);
  if (w.endsWith("ados") || w.endsWith("adas")) w = w.slice(0, -4);
  if (w.endsWith("ado") || w.endsWith("ada")) w = w.slice(0, -3);
  if (w.endsWith("idos") || w.endsWith("idas")) w = w.slice(0, -4);
  if (w.endsWith("ido") || w.endsWith("ida")) w = w.slice(0, -3);
  if (w.endsWith("eros") || w.endsWith("eras")) w = w.slice(0, -4);
  if (w.endsWith("ero") || w.endsWith("era")) w = w.slice(0, -3);
  if (w.endsWith("ores") || w.endsWith("oras")) w = w.slice(0, -4);
  if (w.endsWith("or") || w.endsWith("ora")) w = w.slice(0, -2) + (w.endsWith("or") ? "or" : "ora");
  if (w.endsWith("ajes") || w.endsWith("aje")) w = w.slice(0, -4);
  if (w.endsWith("ivos") || w.endsWith("ivas")) w = w.slice(0, -4);
  if (w.endsWith("ivo") || w.endsWith("iva")) w = w.slice(0, -3);
  if (w.endsWith("ción") || w.endsWith("sión"))
    w = w.slice(0, -5) + (w.endsWith("ción") ? "cion" : "sion");
  if (w.endsWith("ador") || w.endsWith("edor") || w.endsWith("idor")) w = w.slice(0, -4);
  if (w.endsWith("ante") || w.endsWith("ente")) w = w.slice(0, -4);
  if (w.endsWith("miento")) w = w.slice(0, -6);
  if (w.endsWith("imiento")) w = w.slice(0, -7);
  if (w.endsWith("anza")) w = w.slice(0, -4);
  if (w.endsWith("ción")) w = w.slice(0, -5);
  if (w.length > 4) {
    if (w.endsWith("es") || w.endsWith("os") || w.endsWith("as")) w = w.slice(0, -2);
  }
  if (w.length > 3) {
    if (w.endsWith("o") || w.endsWith("a") || w.endsWith("s")) w = w.slice(0, -1);
  }
  if (w.length > 4) {
    if (w.endsWith("ar") || w.endsWith("er") || w.endsWith("ir")) w = w.slice(0, -2);
  }
  return w;
}

function tokenizeAndStem(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s,.;:!?¡¿()]+/)
    .filter((w) => w.length > 2 && !SPANISH_STOPWORDS.has(w))
    .map((w) => spanishStemmer(w));
}

export interface CategorySuggestion {
  category_id: string;
  category_name: string;
  category_color: string;
  confidence: number;
}

interface TicketCategory {
  id: string;
  name: string;
  color: string;
  keywords: string[] | null;
}

/**
 * Banderas de sesión: si el entorno aún no tiene la tabla de correcciones
 * (404/PGRST205) o la Edge Function rechaza el acceso (401/403/404), no se
 * insiste en cada tecla; se sigue directo al fallback por keywords.
 */
let correccionesNoDisponibles = false;
let clasificacionIaNoDisponible = false;

async function fetchFewShotExamples(): Promise<string> {
  if (correccionesNoDisponibles) return "";

  try {
    const { data: corrections, error } = await supabase
      .from("ticket_category_corrections")
      .select(`
        ticket_id,
        categoria_sugerida_id,
        categoria_corregida_id,
        tickets ( title )
      `)
      .not("categoria_sugerida_id", "is", null)
      .not("categoria_corregida_id", "is", null)
      .order("fecha_correccion", { ascending: false })
      .limit(5);

    if (error) {
      if ((error as { code?: string }).code === "PGRST205") correccionesNoDisponibles = true;
      return "";
    }
    if (!corrections || corrections.length === 0) return "";

    const ids = new Set<string>();
    corrections.forEach((c: any) => {
      if (c.categoria_sugerida_id) ids.add(c.categoria_sugerida_id);
      if (c.categoria_corregida_id) ids.add(c.categoria_corregida_id);
    });

    const { data: categories } = await supabase
      .from("ticket_categories")
      .select("id, name")
      .in("id", [...ids]);

    const catMap = new Map((categories || []).map((c: any) => [c.id, c.name]));

    return corrections
      .map((c: any) => {
        const title_ = c.tickets?.title || "Sin título";
        const suggested = catMap.get(c.categoria_sugerida_id) || "?";
        const corrected = catMap.get(c.categoria_corregida_id) || "?";
        return `- Ticket: "${title_}" → IA sugirió: ${suggested} | Categoría correcta: ${corrected}`;
      })
      .join("\n");
  } catch {
    return "";
  }
}

export async function classifyTicketWithAI(
  title: string,
  description: string,
): Promise<CategorySuggestion | null> {
  if (clasificacionIaNoDisponible) {
    return classifyTicketByKeywordsSimple(title, description);
  }

  try {
    // 1. Obtener categorías desde la BD (sin filtro active porque la columna no existe)
    const { data: categories, error } = await supabase
      .from("ticket_categories")
      .select("id, name, color, keywords")
      .order("name");

    if (error || !categories || categories.length === 0) {
      console.error("Error fetching categories:", error);
      return null;
    }

    // 2. Construir el prompt con las categorías disponibles y ejemplos de correcciones
    const categoriesList = categories
      .map((cat: TicketCategory) => {
        const keywords = cat.keywords?.join(", ") || "sin keywords";
        return `- ${cat.name} (keywords: ${keywords})`;
      })
      .join("\n");

    const fewShotExamples = await fetchFewShotExamples();

    const examplesSection = fewShotExamples
      ? `\nEjemplos de clasificaciones correctas (basados en correcciones anteriores):\n${fewShotExamples}\n`
      : "\n";

    const prompt = `Eres un asistente de helpdesk experto en clasificar tickets de soporte técnico.

Categorías disponibles:
${categoriesList}
${examplesSection}
Título del ticket: ${title}
Descripción: ${description.substring(0, 1000)}

Responde ONLY con un JSON en este formato exacto (sin texto adicional):
{
  "category_name": "nombre de la categoría",
  "confidence": 0.95
}

IMPORTANTE: 
- Basa tu respuesta en el contenido del ticket y las keywords de cada categoría.
- Si el ticket describe una falla técnica (computadora, internet, impresora), es "Soporte Técnico".
- Si describe una emergencia o caída del servicio, es "Incidente".
- Si es una solicitud de nuevo servicio o instalación, es "Solicitud de Servicio".
- Si es una pregunta o duda, es "Consulta".
- Si habla de mantenimiento preventivo, es "Mantenimiento".
- Si habla de luz, electricidad o apagones, es "Energía".
- Asigna un confidence alto (0.8+) solo si estás muy seguro.`;

    // 3. Llamar a la Edge Function de clasificación (proxy a OpenRouter, la API key nunca llega al cliente)
    const { data: responseData, error: fnError } = await supabase.functions.invoke(
      "classify-ticket",
      {
        body: { prompt },
      },
    );

    if (fnError) {
      const status = (fnError as { context?: { status?: number } }).context?.status;
      if (status === 401 || status === 403 || status === 404) {
        clasificacionIaNoDisponible = true;
      }
      throw new Error(`Classification API error: ${fnError.message}`);
    }

    const data = responseData;

    console.log("OpenRouter response:", data);

    // Extraer el contenido de la respuesta - manejar diferentes formatos
    let aiResponse = "";
    if (data.choices && data.choices[0]?.message?.content) {
      aiResponse = data.choices[0].message.content;
    } else if (data.choices && data.choices[0]?.message?.reasoning) {
      // Modelos de razonamiento como DeepSeek ponen la respuesta en reasoning
      aiResponse = data.choices[0].message.reasoning;
    } else if (data.choices && data.choices[0]?.message) {
      // A veces el contenido está en otro lugar
      aiResponse =
        typeof data.choices[0].message === "string"
          ? data.choices[0].message
          : JSON.stringify(data.choices[0].message);
    } else if (data.output?.text) {
      aiResponse = data.output.text;
    } else if (data.text) {
      aiResponse = data.text;
    } else if (data.reasoning) {
      // A veces la respuesta está en reasoning
      aiResponse = data.reasoning;
    }

    if (!aiResponse) {
      console.error("Could not extract content from OpenRouter response:", data);
      return classifyTicketByKeywordsSimple(title, description);
    }

    console.log("AI Response content:", aiResponse);

    // 4. Intentar parsear como JSON directamente primero
    let parsed: { category_name: string; confidence: number } | null = null;

    // Buscar un objeto JSON en la respuesta
    const jsonMatch = aiResponse.match(/\{[\s\S]*"category_name"[\s\S]*\}/i);
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]);
        console.log("Parsed JSON from response:", parsed);
      } catch {
        console.log("Could not parse JSON from response");
      }
    }

    // Si no se pudo parsear como JSON, buscar el nombre de categoría en el texto
    if (!parsed) {
      const categoriesLower = categories.map((c: TicketCategory) => c.name.toLowerCase());
      for (const catName of categoriesLower) {
        if (aiResponse.toLowerCase().includes(catName)) {
          parsed = { category_name: catName, confidence: 0.6 };
          console.log("Found category in text:", catName);
          break;
        }
      }
    }

    if (!parsed) {
      console.error("Could not extract category from AI response");
      return classifyTicketByKeywordsSimple(title, description);
    }

    // 5. Buscar la categoría en la lista
    const matchedCategory = categories.find(
      (cat: TicketCategory) => cat.name.toLowerCase() === parsed.category_name.toLowerCase(),
    );

    if (!matchedCategory) {
      // Si no encuentra coincidencia exacta, usar fallback por keywords
      console.log("Category not matched, using fallback...");
      return classifyTicketByKeywordsSimple(title, description);
    }

    return {
      category_id: matchedCategory.id,
      category_name: matchedCategory.name,
      category_color: matchedCategory.color,
      confidence: parsed.confidence || 0.5,
    };
  } catch (error) {
    console.error("Error classifying ticket with AI:", error);
    // Si la IA falla, intentar con fallback de keywords
    return classifyTicketByKeywordsSimple(title, description);
  }
}

// Fallback: Clasificación por keywords con stemming en español
async function classifyTicketByKeywordsSimple(
  title: string,
  description: string,
): Promise<CategorySuggestion | null> {
  try {
    console.log("Fallback: Iniciando clasificación por keywords...");

    const { data: categories, error: catError } = await supabase
      .from("ticket_categories")
      .select("id, name, color, keywords")
      .order("name");

    if (catError) {
      console.error("Fallback: Error fetching categories:", catError);
      return null;
    }

    if (!categories || categories.length === 0) {
      console.log("Fallback: No hay categorías en la BD");
      return null;
    }

    const contentTokens = tokenizeAndStem(`${title} ${description}`);
    const contentStemSet = new Set(contentTokens);

    let bestMatch: { category: TicketCategory; score: number } | null = null;

    for (const category of categories) {
      if (!category.keywords || category.keywords.length === 0) continue;

      const keywordTokens = category.keywords.map((k) => spanishStemmer(k.toLowerCase()));
      let stemScore = 0;
      let exactScore = 0;
      const catTokens = new Set(keywordTokens);

      for (const token of catTokens) {
        if (contentStemSet.has(token)) {
          stemScore += 2;
        }
      }

      const contentRaw = `${title} ${description}`.toLowerCase();
      for (const kw of category.keywords) {
        const kwLower = kw.toLowerCase();
        if (contentRaw.includes(kwLower)) {
          if (keywordTokens.includes(spanishStemmer(kwLower))) {
            exactScore += 1;
          } else {
            stemScore += 1;
          }
        }
      }

      const score = stemScore + exactScore;

      if (score > 0 && (!bestMatch || score > bestMatch.score)) {
        bestMatch = { category, score };
      }
    }

    if (bestMatch) {
      console.log("Fallback classification:", bestMatch.category.name, "score:", bestMatch.score);
      return {
        category_id: bestMatch.category.id,
        category_name: bestMatch.category.name,
        category_color: bestMatch.category.color,
        confidence: Math.min(bestMatch.score / 5, 0.7),
      };
    }

    return null;
  } catch (error) {
    console.error("Error in fallback classification:", error);
    return null;
  }
}
