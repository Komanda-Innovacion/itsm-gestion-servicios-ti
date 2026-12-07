// La instrumentación de OpenTelemetry debe activarse antes de la primera
// petición HTTP del navegador: por eso se importa antes que la aplicación.
import "@/integrations/otel/init";
import React from "react";
import { createRoot } from "react-dom/client";
import { Analytics } from "@vercel/analytics/react";
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Analytics />
    <App />
  </React.StrictMode>,
);
