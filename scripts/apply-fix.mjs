import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(
  resolve(__dirname, "../supabase/migrations/20260701000000_fix_acuerdo_historial_rls.sql"),
  "utf-8",
);

const supabaseUrl = "https://TU_PROYECTO.supabase.co";
const anonKey =
  "TU_ANON_KEY_PUBLICABLE";

const supabase = createClient(supabaseUrl, anonKey);

try {
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
    body: JSON.stringify({ query: sql }),
  });
  console.log("Status:", response.status);
  const text = await response.text();
  console.log("Response:", text.substring(0, 1000));
} catch (e) {
  console.log("Error:", e.message);
}
