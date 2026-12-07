import { createClient } from 'jsr:@supabase/supabase-js@2';
import { decodeBase64 } from "jsr:@std/encoding@0.224.0/base64";

// ⚠️ Este script debe ejecutarse en un entorno seguro (ej. Edge Function o entorno local de desarrollo)
// Necesitarás configurar las variables de entorno SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

async function migrateTicketImages() {
  console.log("Iniciando migración de imágenes en tickets...");

  // 1. Obtener tickets que tengan imágenes en base64 en description_html
  const { data: tickets, error } = await supabase
    .from('tickets')
    .select('id, description_html')
    .like('description_html', '%data:image/%');

  if (error) throw error;
  console.log(`Tickets encontrados para procesar: ${tickets.length}`);

  for (const ticket of tickets) {
    let html = ticket.description_html || '';
    const regex = /src="data:image\/([a-zA-Z]*);base64,([^"]*)"/g;
    let match;
    let modified = false;

    while ((match = regex.exec(html)) !== null) {
      const ext = match[1];
      const base64Data = match[2];
      
      try {
        // 2. Decodificar y subir a Storage
        const binaryData = decodeBase64(base64Data);
        const fileName = `${ticket.id}/${crypto.randomUUID()}.${ext}`;
        
        const { error: uploadError } = await supabase.storage
          .from('ticket-attachments') // Asegúrate que este bucket exista
          .upload(fileName, binaryData, { contentType: `image/${ext}` });

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('ticket-attachments')
          .getPublicUrl(fileName);

        // 3. Reemplazar Base64 por URL
        html = html.replace(match[0], `src="${publicUrl}"`);
        modified = true;
        console.log(`Imagen migrada para ticket ${ticket.id}`);
      } catch (e) {
        console.error(`Error procesando imagen en ticket ${ticket.id}:`, e);
      }
    }

    // 4. Actualizar el ticket si hubo cambios
    if (modified) {
      await supabase
        .from('tickets')
        .update({ description_html: html })
        .eq('id', ticket.id);
    }
  }
  console.log("Migración completada.");
}

await migrateTicketImages();
