import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") || "";
const TELEGRAM_API = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;
const TELEGRAM_FILE_API = `https://api.telegram.org/file/bot${TELEGRAM_BOT_TOKEN}`;

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

const MODELS = ["openai/gpt-4o-mini", "nvidia/nemotron-nano-12b-v2-vl:free"]; // only free vision model on this account

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type SessionState =
  | "AWAITING_PHOTO"
  | "AWAITING_ORIGIN"
  | "AWAITING_PURCHASE_DATA"
  | "AWAITING_BUSINESS_UNIT"
  | "AWAITING_LOCATION"
  | "AWAITING_CONFIRMATION"
  | "AWAITING_DEACTIVATION_REASON";

interface Session {
  chat_id: number;
  state: SessionState;
  photo_file_id: string | null;
  analysis_data: Record<string, unknown>;
  session_data: Record<string, unknown>;
}

interface AssetSearchResult {
  id: string;
  serial_number: string;
  brand: string;
  model: string;
  description: string;
  status: string;
  hostname: string | null;
  ip_address: string | null;
  operating_system: string | null;
  equipment_types: { name: string } | null;
  business_units: { name: string } | null;
  locations: { name: string } | null;
}

function sendTelegram(method: string, body: Record<string, unknown>): Promise<Response> {
  const url = `${TELEGRAM_API}/${method}`;
  console.log(`Telegram API call: ${method}`);
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
    .then(async (res) => {
      if (!res.ok) {
        const text = await res.text();
        console.error(`Telegram API ${method} failed: ${res.status} ${text.substring(0, 200)}`);
      }
      return res;
    })
    .catch((err) => {
      console.error(`Telegram API ${method} error:`, err);
      throw err;
    });
}

function sendMessage(chatId: number, text: string, replyMarkup?: Record<string, unknown>) {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  return sendTelegram("sendMessage", payload);
}

function editMessageText(
  chatId: number,
  messageId: number,
  text: string,
  replyMarkup?: Record<string, unknown>,
) {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  return sendTelegram("editMessageText", payload);
}

function answerCallbackQuery(callbackQueryId: string, text?: string) {
  return sendTelegram("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text: text || "",
  });
}

function sendChatAction(chatId: number, action: string) {
  return sendTelegram("sendChatAction", { chat_id: chatId, action });
}

function extractTextContent(msg: Record<string, unknown>): string {
  return (msg.text as string) || (msg.caption as string) || "";
}

function extractCommand(text: string): { command: string; args: string } {
  const parts = text.trim().split(/\s+/);
  const cmd = parts[0].toLowerCase().split("@")[0];
  const args = parts.slice(1).join(" ");
  return { command: cmd, args };
}

async function getTelegramFilePath(fileId: string): Promise<string | null> {
  try {
    const res = await fetch(`${TELEGRAM_API}/getFile?file_id=${fileId}`);
    const data = await res.json();
    if (data.ok && data.result?.file_path) {
      return data.result.file_path;
    }
    return null;
  } catch {
    return null;
  }
}

async function downloadTelegramFile(filePath: string): Promise<Uint8Array | null> {
  try {
    const url = `${TELEGRAM_FILE_API}/${filePath}`;
    const res = await fetch(url);
    if (res.ok) {
      return new Uint8Array(await res.arrayBuffer());
    }
    console.error("Download failed:", res.status, res.statusText, url.substring(0, 80));
    return null;
  } catch (err) {
    console.error("Download error:", err);
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function analyzeImageWithAI(
  imageBytes: Uint8Array,
  mimeType: string,
): Promise<Record<string, unknown> | null> {
  const dataUri = `data:${mimeType};base64,${bytesToBase64(imageBytes)}`;

  const prompt = `Eres un asistente de inventario de TI especializado en identificar equipos de cómputo.
Analiza la imagen y extrae la siguiente información del equipo MOSTRADO:

- equipment_type: el tipo de equipo (Laptop, Desktop, Server, Printer, Monitor, Switch, Router, UPS, Tablet, Celular, Otro)
- brand: la marca del equipo (ej. Dell, HP, Lenovo, etc.)
- model: el modelo exacto del equipo
- serial_number: el número de serie visible en las etiquetas del equipo
- description: una descripción breve del equipo

Responde SOLO con un objeto JSON válido, sin texto adicional, sin markdown:
{
  "equipment_type": "Laptop",
  "brand": "Dell",
  "model": "Latitude 5420",
  "serial_number": "ABC123XYZ",
  "description": "Laptop Dell Latitude 5420 color negro"
}

Si no puedes determinar un campo, usa null.`;

  let lastError = "";

  for (const model of MODELS) {
    try {
      console.log(`Trying model: ${model}, payload size: ${(dataUri.length / 1024).toFixed(0)}KB`);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 55000);
      const response = await fetch(OPENROUTER_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "HTTP-Referer": "https://ejemplo.com",
          "X-Title": "ITSM - Gestión de Servicios de TI",
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                { type: "image_url", image_url: { url: dataUri } },
              ],
            },
          ],
          max_tokens: 500,
          temperature: 0.1,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!response.ok) {
        const errText = await response.text();
        lastError = `${response.status}: ${errText.substring(0, 300)}`;
        console.error(`Model ${model} failed:`, lastError);
        continue;
      }

      const data = await response.json();
      let content = "";

      if (data.choices?.[0]?.message?.content) {
        content = data.choices[0].message.content;
      } else if (data.choices?.[0]?.message?.reasoning) {
        content = data.choices[0].message.reasoning;
      }

      if (!content) {
        console.error(`Model ${model} returned no content`);
        continue;
      }

      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        console.log(`Model ${model} succeeded:`, JSON.stringify(parsed).substring(0, 200));
        return parsed;
      }

      console.error(`Model ${model} response was not JSON:`, content.substring(0, 200));
    } catch (err) {
      lastError = String(err);
      console.error(`Model ${model} error:`, err);
    }
  }

  console.error("All vision models failed. Last error:", lastError);
  return null;
}

function buildAssetCard(asset: AssetSearchResult): string {
  return [
    `✅ <b>Activo encontrado</b>`,
    ``,
    `🆔 <b>Serie:</b> ${asset.serial_number}`,
    `🏷️ <b>Marca:</b> ${asset.brand}`,
    `📦 <b>Modelo:</b> ${asset.model}`,
    `📝 <b>Descripción:</b> ${asset.description}`,
    `📂 <b>Tipo:</b> ${asset.equipment_types?.name || "N/A"}`,
    `🏢 <b>Unidad:</b> ${asset.business_units?.name || "N/A"}`,
    `📍 <b>Ubicación:</b> ${asset.locations?.name || "N/A"}`,
    `📊 <b>Estado:</b> ${asset.status}`,
    asset.hostname ? `💻 <b>Hostname:</b> ${asset.hostname}` : null,
    asset.ip_address ? `🌐 <b>IP:</b> ${asset.ip_address}` : null,
    asset.operating_system ? `⚙️ <b>OS:</b> ${asset.operating_system}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

function buildAssetActionsKeyboard(assetId: string, currentStatus?: string) {
  const statusText = currentStatus === "Activo" ? "🔄 Dar de baja" : "🔄 Reactivar";
  return {
    inline_keyboard: [
      [
        { text: "🏢 Cambiar Unidad", callback_data: `chbu:${assetId}` },
        { text: "📍 Cambiar Ubicación", callback_data: `chlo:${assetId}` },
      ],
      [{ text: statusText, callback_data: `chst:${assetId}` }],
    ],
  };
}

function buildNewAssetPreview(
  analysis: Record<string, unknown>,
  sessionData: Record<string, unknown>,
): string {
  const lines = [
    `📋 <b>Resumen del nuevo activo</b>`,
    ``,
    `🖼️ <b>Tipo:</b> ${analysis.equipment_type || "Pendiente"}`,
    `🏷️ <b>Marca:</b> ${analysis.brand || "Pendiente"}`,
    `📦 <b>Modelo:</b> ${analysis.model || "Pendiente"}`,
    `🆔 <b>Serie:</b> ${analysis.serial_number || "Pendiente"}`,
    `📝 <b>Descripción:</b> ${analysis.description || "Pendiente"}`,
    ``,
  ];

  if (sessionData.origin === "new_purchase") {
    lines.push(`💳 <b>Origen:</b> Compra nueva`);
    if (sessionData.purchase_data) {
      lines.push(`📄 <b>Datos de compra:</b> ${sessionData.purchase_data}`);
    }
  } else {
    lines.push(`💳 <b>Origen:</b> Activo existente no registrado`);
  }

  lines.push(
    ``,
    `🏢 <b>Unidad de Negocio:</b> ${(sessionData as Record<string, unknown>).business_unit_name || "Pendiente"}`,
    `📍 <b>Ubicación:</b> ${(sessionData as Record<string, unknown>).location_name || "Pendiente"}`,
  );

  return lines.join("\n");
}

async function getOrCreateSession(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
): Promise<Session | null> {
  const { data, error } = await supabase
    .from("telegram_sessions")
    .select("*")
    .eq("chat_id", chatId)
    .maybeSingle();

  if (error) {
    console.error("Error getting session:", error);
    return null;
  }

  if (data) {
    return data as Session;
  }

  const { data: newSession, error: insertError } = await supabase
    .from("telegram_sessions")
    .insert({
      chat_id: chatId,
      state: "AWAITING_PHOTO",
      photo_file_id: null,
      analysis_data: {},
      session_data: {},
    })
    .select()
    .single();

  if (insertError) {
    console.error("Error creating session:", insertError);
    return null;
  }

  return newSession as Session;
}

async function updateSession(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  updates: Partial<Session>,
) {
  const { error } = await supabase
    .from("telegram_sessions")
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    } as Record<string, unknown>)
    .eq("chat_id", chatId);

  if (error) {
    console.error("Error updating session:", error);
  }
}

async function searchAssetBySerial(
  supabase: ReturnType<typeof createClient>,
  serialNumber: string,
): Promise<AssetSearchResult | null> {
  const { data, error } = await supabase
    .from("assets")
    .select("*, equipment_types(name), business_units(name), locations(name)")
    .ilike("serial_number", serialNumber.trim())
    .maybeSingle();

  if (error) {
    console.error("Error searching asset:", error);
    return null;
  }

  return data as AssetSearchResult | null;
}

async function searchAssetByBrandModel(
  supabase: ReturnType<typeof createClient>,
  brand: string,
  model: string,
): Promise<AssetSearchResult | null> {
  const { data, error } = await supabase
    .from("assets")
    .select("*, equipment_types(name), business_units(name), locations(name)")
    .ilike("brand", brand.trim())
    .ilike("model", `%${model.trim()}%`)
    .maybeSingle();

  if (error) {
    console.error("Error searching asset:", error);
    return null;
  }

  return data as AssetSearchResult | null;
}

async function fetchBusinessUnits(
  supabase: ReturnType<typeof createClient>,
): Promise<Array<{ id: string; name: string }>> {
  const { data, error } = await supabase.from("business_units").select("id, name").order("name");

  if (error) {
    console.error("Error fetching business units:", error);
    return [];
  }
  return data || [];
}

async function fetchLocations(
  supabase: ReturnType<typeof createClient>,
): Promise<Array<{ id: string; name: string }>> {
  const { data, error } = await supabase.from("locations").select("id, name").order("name");

  if (error) {
    console.error("Error fetching locations:", error);
    return [];
  }
  return data || [];
}

async function fetchEquipmentTypes(
  supabase: ReturnType<typeof createClient>,
): Promise<Array<{ id: string; name: string }>> {
  const { data, error } = await supabase.from("equipment_types").select("id, name").order("name");

  if (error) {
    console.error("Error fetching equipment types:", error);
    return [];
  }
  return data || [];
}

async function handleStart(chatId: number) {
  const welcome = `🤖 <b>ITSM - Gestión de Servicios de TI Bot</b>

Este bot te permite identificar y registrar activos de cómputo usando inteligencia artificial.

<b>Comandos disponibles:</b>
/start - Mostrar este mensaje
/help - Ayuda detallada
/status SERIE - Buscar activo por número de serie
/cancel - Cancelar operación actual

<b>Cómo usar:</b>
1. Envía una <b>foto</b> del equipo
2. La IA identificará marca, modelo y serie
3. Si existe en BD, te mostrará los datos
4. Si no existe, te guiará para registrarlo`;

  await sendMessage(chatId, welcome);
}

async function handleHelp(chatId: number) {
  const help = `📖 <b>Ayuda - ITSM - Gestión de Servicios de TI Bot</b>

<b>📸 Reconocimiento por foto:</b>
Envía una foto clara del equipo, mostrando la etiqueta con número de serie si es posible.

<b>🔍 Consulta manual:</b>
/status SERIE - Busca un activo por número de serie
Ejemplo: /status ABC123XYZ

<b>📝 Registro de activos:</b>
Si el activo no está en BD, el bot te preguntará:
1. Si es compra nueva o activo existente
2. Unidad de negocio
3. Ubicación
4. Confirmación final

<b>❌ Cancelar:</b>
/cancel - Cancela cualquier operación en curso`;

  await sendMessage(chatId, help);
}

async function handleCancel(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  currentState?: string,
) {
  await updateSession(supabase, chatId, {
    state: "AWAITING_PHOTO",
    photo_file_id: null,
    analysis_data: {},
    session_data: {},
  });

  const msg =
    currentState === "AWAITING_DEACTIVATION_REASON"
      ? "❌ Baja cancelada. El activo no fue modificado."
      : "❌ Operación cancelada. Envíame una foto para empezar de nuevo.";
  await sendMessage(chatId, msg);
}

async function handleStatusCommand(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  serialNumber: string,
) {
  if (!serialNumber) {
    await sendMessage(chatId, "⚠️ Debes proporcionar un número de serie. Ejemplo: /status ABC123");
    return;
  }

  const asset = await searchAssetBySerial(supabase, serialNumber);

  if (asset) {
    await sendMessage(
      chatId,
      buildAssetCard(asset),
      buildAssetActionsKeyboard(asset.id, asset.status),
    );
  } else {
    await sendMessage(
      chatId,
      `❌ No se encontró ningún activo con el número de serie <b>${serialNumber}</b>`,
    );
  }
}

async function handleWebhookCommand(chatId: number) {
  try {
    const res = await fetch(`${TELEGRAM_API}/getWebhookInfo`);
    const data = await res.json();
    if (data.ok) {
      const info = data.result;
      const msg = [
        `📡 <b>Webhook Info:</b>`,
        ``,
        `URL: ${info.url || "N/A"}`,
        `Pending updates: ${info.pending_update_count || 0}`,
        `Last error: ${info.last_error_message || "Ninguno"}`,
        `Max connections: ${info.max_connections || "N/A"}`,
        `Allowed updates: ${(info.allowed_updates || []).join(", ") || "Todo"}`,
      ].join("\n");
      await sendMessage(chatId, msg);
    } else {
      await sendMessage(chatId, `❌ Error al obtener webhook: ${data.description}`);
    }
  } catch (err) {
    await sendMessage(chatId, `❌ Error: ${err}`);
  }
}

async function handlePhoto(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  photo: Record<string, unknown>,
) {
  await sendChatAction(chatId, "typing");
  await updateSession(supabase, chatId, {
    state: "AWAITING_PHOTO",
    photo_file_id: photo.file_id as string,
    analysis_data: {},
    session_data: {},
  });

  const processingMsg = await sendMessage(chatId, "🔍 Analizando imagen...");

  const filePath = await getTelegramFilePath(photo.file_id as string);
  if (!filePath) {
    await sendMessage(chatId, "❌ No pude descargar la imagen. Intenta de nuevo.");
    return;
  }

  const imageBytes = await downloadTelegramFile(filePath);
  if (!imageBytes) {
    await sendMessage(chatId, "❌ Error al descargar la imagen. Intenta de nuevo.");
    return;
  }

  const mimeType = (photo.mime_type as string) || "image/jpeg";
  const analysis = await analyzeImageWithAI(imageBytes, mimeType);

  if (!analysis) {
    await updateSession(supabase, chatId, {
      state: "AWAITING_PHOTO",
      photo_file_id: photo.file_id as string,
      analysis_data: {},
      session_data: {},
    });
    const manualMsg = `❌ No pude analizar la imagen con IA.

Puedes registrar el equipo manualmente escribiendo los datos en este formato:

<code>tipo: Laptop, marca: Dell, modelo: Latitude 5420, serie: ABC123</code>

O escribe /cancel para cancelar.`;
    await sendMessage(chatId, manualMsg);
    return;
  }

  const serialNumber = analysis.serial_number as string | null;

  if (serialNumber) {
    const existingAsset = await searchAssetBySerial(supabase, serialNumber);
    if (existingAsset) {
      await updateSession(supabase, chatId, {
        state: "AWAITING_PHOTO",
        analysis_data: analysis,
      });
      await sendMessage(
        chatId,
        buildAssetCard(existingAsset),
        buildAssetActionsKeyboard(existingAsset.id, existingAsset.status),
      );
      return;
    }
  }

  if (!serialNumber) {
    const brand = analysis.brand as string | null;
    const model = analysis.model as string | null;
    if (brand && model) {
      const existingAsset = await searchAssetByBrandModel(supabase, brand, model);
      if (existingAsset) {
        await updateSession(supabase, chatId, {
          state: "AWAITING_PHOTO",
          analysis_data: analysis,
        });
        await sendMessage(
          chatId,
          buildAssetCard(existingAsset),
          buildAssetActionsKeyboard(existingAsset.id, existingAsset.status),
        );
        return;
      }
    }
  }

  const summary = [
    `📋 <b>Datos identificados:</b>`,
    ``,
    `🖼️ <b>Tipo:</b> ${analysis.equipment_type || "No identificado"}`,
    `🏷️ <b>Marca:</b> ${analysis.brand || "No identificada"}`,
    `📦 <b>Modelo:</b> ${analysis.model || "No identificado"}`,
    `🆔 <b>Serie:</b> ${analysis.serial_number || "No visible"}`,
    `📝 <b>Descripción:</b> ${analysis.description || "N/A"}`,
    ``,
    `❌ <b>No encontré este activo en la base de datos.</b>`,
    ``,
    `¿Quieres registrarlo?`,
  ].join("\n");

  const keyboard = {
    inline_keyboard: [
      [
        { text: "✅ Sí, registrar", callback_data: "origin:new_purchase" },
        { text: "🔄 Ya existía, no estaba en BD", callback_data: "origin:existing_asset" },
      ],
      [{ text: "❌ No, cancelar", callback_data: "cancel" }],
    ],
  };

  await updateSession(supabase, chatId, {
    state: "AWAITING_ORIGIN",
    photo_file_id: photo.file_id as string,
    analysis_data: analysis,
  });

  await sendMessage(chatId, summary, keyboard);
}

async function handleOriginChoice(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  callbackId: string,
  origin: string,
) {
  await answerCallbackQuery(callbackId);

  const session = await getOrCreateSession(supabase, chatId);
  if (!session) return;

  const sessionData = { ...session.session_data, origin };

  if (origin === "new_purchase") {
    await updateSession(supabase, chatId, {
      state: "AWAITING_PURCHASE_DATA",
      session_data: sessionData,
    });
    await editMessageText(
      chatId,
      messageId,
      `📄 <b>Datos de compra</b>\n\nPor favor, proporciona los datos de la compra en este formato:\n\n<code>fecha: AAAA-MM-DD, proveedor: nombre, factura: número, monto: 0000</code>\n\nO escribe "no tengo" si no tienes los datos.`,
    );
  } else {
    sessionData.purchase_data = "Activo existente no registrado previamente";
    await updateSession(supabase, chatId, {
      state: "AWAITING_BUSINESS_UNIT",
      session_data: sessionData,
    });
    await showBusinessUnitSelection(supabase, chatId, messageId);
  }
}

async function showBusinessUnitSelection(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId?: number,
) {
  const units = await fetchBusinessUnits(supabase);

  if (units.length === 0) {
    await sendMessage(
      chatId,
      "❌ No hay unidades de negocio configuradas. Contacta al administrador.",
    );
    return;
  }

  const keyboard = {
    inline_keyboard: chunkArray(
      units.map((u) => ({
        text: u.name,
        callback_data: `bu:${u.id}`,
      })),
      2,
    ),
  };

  const text = "🏢 <b>Selecciona la Unidad de Negocio:</b>";

  if (messageId) {
    await editMessageText(chatId, messageId, text, keyboard);
  } else {
    await sendMessage(chatId, text, keyboard);
  }
}

async function handleBusinessUnitChoice(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  callbackId: string,
  unitId: string,
  unitName: string,
) {
  await answerCallbackQuery(callbackId);

  const session = await getOrCreateSession(supabase, chatId);
  if (!session) return;

  const sessionData = {
    ...session.session_data,
    business_unit_id: unitId,
    business_unit_name: unitName,
  };

  await updateSession(supabase, chatId, {
    state: "AWAITING_LOCATION",
    session_data: sessionData,
  });

  await showLocationSelection(supabase, chatId, messageId);
}

async function showLocationSelection(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId?: number,
) {
  const locations = await fetchLocations(supabase);

  if (locations.length === 0) {
    await sendMessage(chatId, "❌ No hay ubicaciones configuradas. Contacta al administrador.");
    return;
  }

  const keyboard = {
    inline_keyboard: chunkArray(
      locations.map((l) => ({
        text: l.name,
        callback_data: `loc:${l.id}`,
      })),
      2,
    ),
  };

  const text = "📍 <b>Selecciona la Ubicación:</b>";

  if (messageId) {
    await editMessageText(chatId, messageId, text, keyboard);
  } else {
    await sendMessage(chatId, text, keyboard);
  }
}

async function handleLocationChoice(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  callbackId: string,
  locationId: string,
  locationName: string,
) {
  await answerCallbackQuery(callbackId);

  const session = await getOrCreateSession(supabase, chatId);
  if (!session) return;

  const sessionData = {
    ...session.session_data,
    location_id: locationId,
    location_name: locationName,
  };

  await updateSession(supabase, chatId, {
    state: "AWAITING_CONFIRMATION",
    session_data: sessionData,
  });

  const preview = buildNewAssetPreview(session.analysis_data, sessionData);

  const keyboard = {
    inline_keyboard: [
      [{ text: "✅ Confirmar y crear", callback_data: "confirm_create" }],
      [{ text: "❌ Cancelar", callback_data: "cancel" }],
    ],
  };

  await editMessageText(chatId, messageId, preview, keyboard);
}

async function handleConfirmCreate(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  callbackId: string,
) {
  await answerCallbackQuery(callbackId, "Creando activo...");

  const session = await getOrCreateSession(supabase, chatId);
  if (!session) return;

  const analysis = session.analysis_data;
  const sessionData = session.session_data;

  const eqTypeName = (analysis.equipment_type as string) || "Otro";

  const eqTypes = await fetchEquipmentTypes(supabase);
  let eqTypeId = eqTypes.find((t) => t.name.toLowerCase().includes(eqTypeName.toLowerCase()))?.id;

  if (!eqTypeId && eqTypes.length > 0) {
    eqTypeId = eqTypes[0].id;
  }

  if (!eqTypeId) {
    const { data: defaultType } = await supabase
      .from("equipment_types")
      .select("id")
      .limit(1)
      .single();
    eqTypeId = defaultType?.id || null;
  }

  const assetData: Record<string, unknown> = {
    serial_number: (analysis.serial_number as string) || `SN-${Date.now()}`,
    brand: (analysis.brand as string) || "No especificada",
    model: (analysis.model as string) || "No especificado",
    description:
      (analysis.description as string) ||
      `${analysis.equipment_type || "Equipo"} - ${analysis.brand || ""} ${analysis.model || ""}`.trim(),
    equipment_type_id: eqTypeId,
    business_unit_id: sessionData.business_unit_id as string,
    location_id: (sessionData.location_id as string) || null,
    status: "Activo",
    tiempo_garantia: 0,
    purchase_id: null,
  };

  const { data: newAsset, error: assetError } = await supabase
    .from("assets")
    .insert(assetData)
    .select("id, serial_number, brand, model")
    .single();

  if (assetError) {
    console.error("Error creating asset:", assetError);
    await editMessageText(
      chatId,
      messageId,
      `❌ <b>Error al crear el activo:</b>\n${assetError.message}`,
    );
    return;
  }

  await updateSession(supabase, chatId, {
    state: "AWAITING_PHOTO",
    photo_file_id: null,
    analysis_data: {},
    session_data: {},
  });

  const successText = [
    `✅ <b>Activo registrado exitosamente!</b>`,
    ``,
    `🆔 <b>Serie:</b> ${newAsset.serial_number}`,
    `🏷️ <b>Marca:</b> ${(analysis.brand as string) || ""}`,
    `📦 <b>Modelo:</b> ${(analysis.model as string) || ""}`,
    `🏢 <b>Unidad:</b> ${(sessionData as Record<string, unknown>).business_unit_name as string}`,
    `📍 <b>Ubicación:</b> ${(sessionData as Record<string, unknown>).location_name as string}`,
    ``,
    `📸 Puedes enviar otra foto para seguir registrando activos.`,
  ].join("\n");

  await editMessageText(chatId, messageId, successText);
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size));
  }
  return result;
}

async function getAssetById(
  supabase: ReturnType<typeof createClient>,
  assetId: string,
): Promise<AssetSearchResult | null> {
  const { data, error } = await supabase
    .from("assets")
    .select("*, equipment_types(name), business_units(name), locations(name)")
    .eq("id", assetId)
    .maybeSingle();

  if (error) {
    console.error("Error fetching asset:", error);
    return null;
  }

  return data as AssetSearchResult | null;
}

async function handleChangeBusinessUnit(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  assetId: string,
) {
  const session = await getOrCreateSession(supabase, chatId);
  await updateSession(supabase, chatId, {
    session_data: { ...session?.session_data, pending_bu_change: { asset_id: assetId } },
  } as any);

  const units = await fetchBusinessUnits(supabase);

  if (units.length === 0) {
    await editMessageText(chatId, messageId, "❌ No hay unidades de negocio configuradas.");
    return;
  }

  const keyboard = {
    inline_keyboard: chunkArray(
      units.map((u) => ({
        text: u.name,
        callback_data: `cb:${u.id}`,
      })),
      2,
    ),
  };

  await editMessageText(
    chatId,
    messageId,
    "🏢 <b>Selecciona la nueva Unidad de Negocio:</b>",
    keyboard,
  );
}

async function handleChangeLocation(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  assetId: string,
) {
  const session = await getOrCreateSession(supabase, chatId);
  await updateSession(supabase, chatId, {
    session_data: { ...session?.session_data, pending_loc_change: { asset_id: assetId } },
  } as any);

  const locations = await fetchLocations(supabase);

  if (locations.length === 0) {
    await editMessageText(chatId, messageId, "❌ No hay ubicaciones configuradas.");
    return;
  }

  const keyboard = {
    inline_keyboard: chunkArray(
      locations.map((l) => ({
        text: l.name,
        callback_data: `cl:${l.id}`,
      })),
      2,
    ),
  };

  await editMessageText(chatId, messageId, "📍 <b>Selecciona la nueva Ubicación:</b>", keyboard);
}

async function handleSelectBusinessUnit(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  callbackId: string,
  unitId: string,
) {
  const session = await getOrCreateSession(supabase, chatId);
  const assetId = (session?.session_data as any)?.pending_bu_change?.asset_id;
  if (!assetId) {
    await answerCallbackQuery(callbackId, "Error: sesión expirada");
    await editMessageText(
      chatId,
      messageId,
      "❌ La sesión expiró. Envía una foto del equipo para empezar de nuevo.",
    );
    return;
  }

  const { data: buData } = await supabase
    .from("business_units")
    .select("name")
    .eq("id", unitId)
    .single();
  const unitName = buData?.name || "Desconocida";

  await answerCallbackQuery(callbackId, `Cambiando a ${unitName}...`);

  const { error } = await supabase
    .from("assets")
    .update({ business_unit_id: unitId })
    .eq("id", assetId);

  if (error) {
    console.error("Error updating asset business unit:", error);
    await editMessageText(chatId, messageId, "❌ Error al actualizar la unidad de negocio.");
    return;
  }

  const asset = await getAssetById(supabase, assetId);
  if (asset) {
    const text = `✅ <b>Unidad de negocio actualizada</b>\n\n${buildAssetCard(asset)}`;
    await editMessageText(chatId, messageId, text);
  } else {
    await editMessageText(
      chatId,
      messageId,
      `✅ Unidad de negocio actualizada a <b>${unitName}</b>`,
    );
  }

  // Clear pending change
  const cleanData = { ...session?.session_data };
  delete (cleanData as any).pending_bu_change;
  await updateSession(supabase, chatId, {
    session_data: cleanData,
  } as any);
}

async function handleSelectLocation(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  callbackId: string,
  locationId: string,
) {
  const session = await getOrCreateSession(supabase, chatId);
  const assetId = (session?.session_data as any)?.pending_loc_change?.asset_id;
  if (!assetId) {
    await answerCallbackQuery(callbackId, "Error: sesión expirada");
    await editMessageText(
      chatId,
      messageId,
      "❌ La sesión expiró. Envía una foto del equipo para empezar de nuevo.",
    );
    return;
  }

  const { data: locData } = await supabase
    .from("locations")
    .select("name")
    .eq("id", locationId)
    .single();
  const locationName = locData?.name || "Desconocida";

  await answerCallbackQuery(callbackId, `Cambiando a ${locationName}...`);

  const { error } = await supabase
    .from("assets")
    .update({ location_id: locationId })
    .eq("id", assetId);

  if (error) {
    console.error("Error updating asset location:", error);
    await editMessageText(chatId, messageId, "❌ Error al actualizar la ubicación.");
    return;
  }

  const asset = await getAssetById(supabase, assetId);
  if (asset) {
    const text = `✅ <b>Ubicación actualizada</b>\n\n${buildAssetCard(asset)}`;
    await editMessageText(chatId, messageId, text);
  } else {
    await editMessageText(chatId, messageId, `✅ Ubicación actualizada a <b>${locationName}</b>`);
  }

  // Clear pending change
  const cleanData = { ...session?.session_data };
  delete (cleanData as any).pending_loc_change;
  await updateSession(supabase, chatId, {
    session_data: cleanData,
  } as any);
}

async function handleChangeStatus(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  messageId: number,
  assetId: string,
) {
  const asset = await getAssetById(supabase, assetId);
  if (!asset) {
    await editMessageText(chatId, messageId, "❌ No se encontró el activo.");
    return;
  }

  if (asset.status === "Activo") {
    const session = await getOrCreateSession(supabase, chatId);
    await updateSession(supabase, chatId, {
      state: "AWAITING_DEACTIVATION_REASON",
      session_data: { pending_deactivation_asset_id: assetId },
    } as any);

    await editMessageText(
      chatId,
      messageId,
      `❌ <b>Dar de baja activo</b>\n\n<b>Serie:</b> ${asset.serial_number}\n<b>Marca:</b> ${asset.brand} ${asset.model}\n\nPor favor, escribe el <b>motivo de la baja</b>:\n\nEjemplo: "Equipo obsoleto, se reemplaza por modelo nuevo"\n\nO escribe /cancel para cancelar.`,
    );
  } else {
    const newStatus = "Activo";
    const { error } = await supabase
      .from("assets")
      .update({
        status: newStatus,
        deactivation_date: null,
        deactivation_reason: null,
      })
      .eq("id", assetId);

    if (error) {
      console.error("Error reactivating asset:", error);
      await editMessageText(chatId, messageId, "❌ Error al reactivar el activo.");
      return;
    }

    const updatedAsset = await getAssetById(supabase, assetId);
    if (updatedAsset) {
      const text = `✅ <b>Reactivado</b>\n\n${buildAssetCard(updatedAsset)}`;
      await editMessageText(chatId, messageId, text, buildAssetActionsKeyboard(assetId, newStatus));
    } else {
      await editMessageText(chatId, messageId, `✅ Activo reactivado.`);
    }
  }
}

async function handleCallbackQuery(
  supabase: ReturnType<typeof createClient>,
  callbackQuery: Record<string, unknown>,
) {
  const data = callbackQuery.data as string;
  const msg = callbackQuery.message as Record<string, unknown>;
  const chatId = (msg?.chat as Record<string, unknown>)?.id as number;
  const messageId = msg?.message_id as number;
  const callbackId = callbackQuery.id as string;

  console.log(`Callback query: data="${data}", chatId=${chatId}, messageId=${messageId}`);

  if (!callbackId) {
    console.error("Missing callbackId");
    return;
  }

  if (!chatId || !data) {
    await answerCallbackQuery(callbackId, "Error: sesión no válida");
    return;
  }

  // Fast answer: dismiss loading immediately for ALL known callbacks
  await answerCallbackQuery(callbackId);

  switch (true) {
    case data === "cancel":
      {
        const session = await getOrCreateSession(supabase, chatId);
        await handleCancel(supabase, chatId, session?.state);
      }
      return;

    case data.startsWith("origin:"):
      await handleOriginChoice(supabase, chatId, messageId, callbackId, data.split(":")[1]);
      return;

    case data.startsWith("bu:"):
      {
        const unitId = data.split(":")[1];
        const { data: buData } = await supabase
          .from("business_units")
          .select("name")
          .eq("id", unitId)
          .single();
        const unitName = buData?.name || "Desconocida";
        await handleBusinessUnitChoice(supabase, chatId, messageId, callbackId, unitId, unitName);
      }
      return;

    case data.startsWith("loc:"):
      {
        const locationId = data.split(":")[1];
        const { data: locData } = await supabase
          .from("locations")
          .select("name")
          .eq("id", locationId)
          .single();
        const locationName = locData?.name || "Desconocida";
        await handleLocationChoice(
          supabase,
          chatId,
          messageId,
          callbackId,
          locationId,
          locationName,
        );
      }
      return;

    case data === "confirm_create":
      await handleConfirmCreate(supabase, chatId, messageId, callbackId);
      return;

    case data.startsWith("chbu:"):
      try {
        await handleChangeBusinessUnit(supabase, chatId, messageId, data.split(":")[1]);
      } catch (err) {
        console.error("Error in change BU handler:", err);
      }
      return;

    case data.startsWith("chlo:"):
      try {
        await handleChangeLocation(supabase, chatId, messageId, data.split(":")[1]);
      } catch (err) {
        console.error("Error in change loc handler:", err);
      }
      return;

    case data.startsWith("chst:"):
      try {
        await handleChangeStatus(supabase, chatId, messageId, data.split(":")[1]);
      } catch (err) {
        console.error("Error in change status handler:", err);
      }
      return;

    case data.startsWith("cb:"):
      {
        const unitId = data.split(":")[1];
        await handleSelectBusinessUnit(supabase, chatId, messageId, callbackId, unitId);
      }
      return;

    case data.startsWith("cl:"):
      {
        const locationId = data.split(":")[1];
        await handleSelectLocation(supabase, chatId, messageId, callbackId, locationId);
      }
      return;

    default:
      await answerCallbackQuery(callbackId, "Opción no válida");
  }
}

async function handleTextMessage(
  supabase: ReturnType<typeof createClient>,
  chatId: number,
  text: string,
) {
  const session = await getOrCreateSession(supabase, chatId);
  if (!session) return;

  switch (session.state) {
    case "AWAITING_PURCHASE_DATA":
      {
        const purchaseData = text === "no tengo" ? "Sin datos de compra" : text;
        const sessionData = { ...session.session_data, purchase_data: purchaseData };
        await updateSession(supabase, chatId, {
          state: "AWAITING_BUSINESS_UNIT",
          session_data: sessionData,
        });
        await sendMessage(chatId, "✅ Datos de compra guardados.");
        await showBusinessUnitSelection(supabase, chatId);
      }
      return;

    case "AWAITING_DEACTIVATION_REASON":
      {
        const assetId = (session.session_data as any)?.pending_deactivation_asset_id;
        if (!assetId) {
          await updateSession(supabase, chatId, {
            state: "AWAITING_PHOTO",
            session_data: {},
          } as any);
          await sendMessage(chatId, "❌ La sesión expiró. Envía una foto para empezar de nuevo.");
          return;
        }

        const reason = text.trim();
        if (!reason) {
          await sendMessage(
            chatId,
            "⚠️ Debes escribir un motivo para la baja. O escribe /cancel para cancelar.",
          );
          return;
        }

        const { error } = await supabase
          .from("assets")
          .update({
            status: "Inactivo",
            deactivation_date: new Date().toISOString(),
            deactivation_reason: reason,
          })
          .eq("id", assetId);

        if (error) {
          console.error("Error deactivating asset:", error);
          await sendMessage(chatId, "❌ Error al dar de baja el activo.");
          return;
        }

        await updateSession(supabase, chatId, {
          state: "AWAITING_PHOTO",
          session_data: {},
        } as any);

        const updatedAsset = await getAssetById(supabase, assetId);
        if (updatedAsset) {
          const text = `❌ <b>Dado de baja</b>\n\n${buildAssetCard(updatedAsset)}`;
          await sendMessage(chatId, text, buildAssetActionsKeyboard(assetId, "Inactivo"));
        } else {
          await sendMessage(chatId, `✅ Activo dado de baja: ${reason}`);
        }
      }
      return;

    default:
      await sendMessage(
        chatId,
        "Envía una foto del equipo para identificarlo, o usa /help para ver los comandos disponibles.",
      );
  }
}

async function handleMessage(
  supabase: ReturnType<typeof createClient>,
  msg: Record<string, unknown>,
) {
  const chatId = (msg.chat as Record<string, unknown>)?.id as number;
  if (!chatId) return;

  const text = extractTextContent(msg);
  const entities = msg.entities as Array<Record<string, unknown>> | undefined;

  if (text && entities?.some((e) => e.type === "bot_command")) {
    const { command, args } = extractCommand(text);

    switch (command) {
      case "/start":
        await handleStart(chatId);
        return;
      case "/help":
        await handleHelp(chatId);
        return;
      case "/cancel":
        {
          const session = await getOrCreateSession(supabase, chatId);
          await handleCancel(supabase, chatId, session?.state);
        }
        return;
      case "/status":
        await handleStatusCommand(supabase, chatId, args);
        return;
      case "/webhook":
        await handleWebhookCommand(chatId);
        return;

      default:
        await sendMessage(
          chatId,
          `Comando desconocido: ${command}. Usa /help para ver los comandos disponibles.`,
        );
    }
    return;
  }

  const photos = msg.photo as Array<Record<string, unknown>> | undefined;
  if (photos && photos.length > 0) {
    const photo = photos.reduce((best, p) => {
      const bestW = (best.width as number) || 0;
      const currW = (p.width as number) || 0;
      const bestDiff = Math.abs(bestW - 800);
      const currDiff = Math.abs(currW - 800);
      return currDiff < bestDiff ? p : best;
    }, photos[0]);
    await handlePhoto(supabase, chatId, photo);
    return;
  }

  if (text) {
    await handleTextMessage(supabase, chatId, text);
    return;
  }

  await sendMessage(
    chatId,
    "Envía una foto del equipo para identificarlo, o usa /help para ver los comandos disponibles.",
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const update = await req.json();
    const updateType = update.message
      ? "message"
      : update.callback_query
        ? "callback_query"
        : "unknown";
    console.log(`Telegram ${updateType}:`, JSON.stringify(update).substring(0, 500));

    if (update.message) {
      await handleMessage(supabase, update.message as Record<string, unknown>);
    } else if (update.callback_query) {
      await handleCallbackQuery(supabase, update.callback_query as Record<string, unknown>);
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error("Error processing update:", errMsg);
    return new Response(JSON.stringify({ error: errMsg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
