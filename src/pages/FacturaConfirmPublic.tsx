import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle, AlertCircle, FileText } from "lucide-react";
import AppFooter from "@/components/common/AppFooter";
import { RouteProgressBar } from "@/components/common/RouteFallback";

const FacturaConfirmPublic: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<{
    type: "success" | "error" | "info";
    title: string;
    message: string;
    folio?: string;
  } | null>(null);

  useEffect(() => {
    const facturaId = searchParams.get("facturaId");
    const token = searchParams.get("token");

    if (!facturaId) {
      setLoading(false);
      setResult({
        type: "error",
        title: "Enlace inválido",
        message: "El enlace de confirmación no es válido. Falta el ID de la factura.",
      });
      return;
    }

    const confirmFactura = async () => {
      try {
        const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
        const response = await fetch(
          `${SUPABASE_URL}/functions/v1/confirm-factura-reception?facturaId=${facturaId}&token=${token}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
          },
        );

        if (response.redirected) {
          const redirectUrl = response.url;
          const params = new URL(redirectUrl).searchParams;

          const status = params.get("status");
          const message = params.get("message");
          const folio = params.get("folio");
          const error = params.get("error");

          if (status === "success") {
            setResult({
              type: "success",
              title: "¡Confirmación Exitosa!",
              message: message
                ? decodeURIComponent(message.replace(/\+/g, " "))
                : "La factura ha sido confirmada exitosamente.",
              folio: folio || undefined,
            });
          } else if (status === "already_confirmed") {
            setResult({
              type: "info",
              title: "Ya Confirmada",
              message: message
                ? decodeURIComponent(message.replace(/\+/g, " "))
                : "Esta factura ya fue confirmada anteriormente.",
              folio: folio || undefined,
            });
          } else {
            setResult({
              type: "error",
              title: "Error",
              message: error
                ? "Error: " + error.replace(/_/g, " ")
                : message
                  ? decodeURIComponent(message.replace(/\+/g, " "))
                  : "Error al procesar la confirmación.",
            });
          }
        } else {
          const data = await response.json();

          if (data.success) {
            setResult({
              type: "success",
              title: "¡Confirmación Exitosa!",
              message: data.message || "La factura ha sido confirmada exitosamente.",
              folio: data.folio || undefined,
            });
          } else if (data.message?.includes("ya fue confirmada")) {
            setResult({
              type: "info",
              title: "Ya Confirmada",
              message: data.message,
              folio: data.folio || undefined,
            });
          } else {
            setResult({
              type: "error",
              title: "Error",
              message: data.message || "Error al procesar la confirmación.",
            });
          }
        }
      } catch (error) {
        console.error("Error confirming factura:", error);
        setResult({
          type: "error",
          title: "Error de conexión",
          message: "No se pudo conectar con el servidor. Por favor intenta de nuevo.",
        });
      } finally {
        setLoading(false);
      }
    };

    confirmFactura();
  }, [searchParams]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-900 dark:to-slate-800 flex flex-col items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="pt-8 pb-8">
          <div className="text-center space-y-6">
            {loading && (
              <>
                <RouteProgressBar />
                <div className="mx-auto h-1.5 w-40 overflow-hidden rounded-full bg-muted">
                  <div className="h-full w-1/2 animate-route-progress rounded-full bg-indigo-500/80 motion-reduce:animate-none" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold">Confirmando factura...</h2>
                  <p className="text-muted-foreground mt-2">Por favor espera un momento</p>
                </div>
              </>
            )}

            {!loading && result && (
              <>
                <div
                  className={`mx-auto w-20 h-20 rounded-full flex items-center justify-center ${
                    result.type === "success"
                      ? "bg-green-100 dark:bg-green-900"
                      : result.type === "error"
                        ? "bg-red-100 dark:bg-red-900"
                        : "bg-blue-100 dark:bg-blue-900"
                  }`}
                >
                  {result.type === "success" && (
                    <CheckCircle className="h-10 w-10 text-green-600 dark:text-green-400" />
                  )}
                  {result.type === "error" && (
                    <AlertCircle className="h-10 w-10 text-red-600 dark:text-red-400" />
                  )}
                  {result.type === "info" && (
                    <CheckCircle className="h-10 w-10 text-blue-600 dark:text-blue-400" />
                  )}
                </div>

                <div>
                  <h2
                    className={`text-2xl font-bold ${
                      result.type === "success"
                        ? "text-green-600 dark:text-green-400"
                        : result.type === "error"
                          ? "text-red-600 dark:text-red-400"
                          : "text-blue-600 dark:text-blue-400"
                    }`}
                  >
                    {result.title}
                  </h2>
                  <p className="text-muted-foreground mt-2">{result.message}</p>
                  {result.folio && (
                    <p className="text-lg font-semibold mt-2 text-foreground">
                      Folio: {result.folio}
                    </p>
                  )}
                </div>

                {result.type === "success" && (
                  <div className="bg-green-50 dark:bg-green-900/30 border border-green-200 dark:border-green-800 rounded-lg p-4">
                    <p className="text-sm text-green-800 dark:text-green-200">
                      <strong>¡Gracias por confirmar la recepción de la factura!</strong>
                    </p>
                    <p className="text-sm text-green-700 dark:text-green-300 mt-2">
                      El área de TI ha sido notificada.
                    </p>
                  </div>
                )}

                {result.type === "error" && (
                  <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-lg p-4">
                    <p className="text-sm text-red-800 dark:text-red-200">
                      Por favor, contacta al área de TI si el problema persiste.
                    </p>
                  </div>
                )}

                <Button onClick={() => window.close()} className="gap-2">
                  Cerrar
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
      <AppFooter variant="public" />
    </div>
  );
};

export default FacturaConfirmPublic;
