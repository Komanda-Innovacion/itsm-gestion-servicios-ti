import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import AppFooter from "@/components/common/AppFooter";
import { toast } from "sonner";
import { Mail, Shield, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { usePlatformIdentity } from "@/hooks/usePlatformIdentity";

const RecoveryCode = () => {
  const navigate = useNavigate();
  const { data: identidad } = usePlatformIdentity();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    const organizacion = identidad?.nombre_organizacion?.trim();
    document.title = `Recuperar contraseña | ITSM${organizacion ? ` · ${organizacion}` : ""}`;
  }, [identidad?.nombre_organizacion]);

  const sendCode = async () => {
    if (!email) {
      toast.error("Ingresa tu correo electrónico");
      return;
    }
    try {
      setSending(true);
      const { error, data } = await supabase.functions.invoke("recovery-request", {
        body: { email },
      });
      if (error) {
        const detail = (error as any)?.context?.response?.error || (error as any)?.message;
        throw new Error(detail || "No se pudo enviar el código");
      }
      if ((data as any)?.error) {
        throw new Error((data as any)?.details || (data as any)?.error);
      }
      if ((data as any)?.throttled) {
        toast.info(
          "Ya solicitaste un código hace poco. Espera 1 minuto antes de intentar de nuevo.",
        );
        return;
      }
      setCodeSent(true);
      toast.success("Código enviado. Revisa tu email (vigencia 10 minutos).");
    } catch (err: any) {
      toast.error(err.message || "No se pudo enviar el código");
    } finally {
      setSending(false);
    }
  };

  const resetPassword = async () => {
    if (!email || !code || !password || !confirm) {
      toast.error("Completa todos los campos");
      return;
    }
    if (password.length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    if (password !== confirm) {
      toast.error("Las contraseñas no coinciden");
      return;
    }

    try {
      setVerifying(true);
      const { error, data } = await supabase.functions.invoke("recovery-verify", {
        body: { email, code, new_password: password },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast.success("Contraseña actualizada correctamente. Inicia sesión.");
      navigate("/auth");
    } catch (err: any) {
      toast.error(err.message || "Código inválido o expirado");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-950 dark:to-blue-950">
      <Card className="w-full max-w-md shadow-xl border-border/50">
        <CardHeader className="text-center">
          <div className="mx-auto w-14 h-14 bg-gradient-to-br from-primary to-accent rounded-2xl flex items-center justify-center mb-4 shadow-lg">
            <Shield className="w-7 h-7 text-white" />
          </div>
          <CardTitle className="text-2xl font-bold">Recuperar contraseña</CardTitle>
          <CardDescription>Te enviaremos un código de 6 dígitos a tu correo</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {!codeSent ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Correo electrónico</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="correo@ejemplo.com"
                    className="pl-10 h-12"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>
              <Button onClick={sendCode} disabled={sending || !email} className="w-full h-12">
                {sending ? "Enviando código..." : "Enviar código"}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="code">Código de verificación</Label>
                <Input
                  id="code"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  className="h-12 text-center text-lg tracking-widest font-bold"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Nueva contraseña</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Mínimo 6 caracteres"
                    className="h-12 pr-10"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm">Confirmar contraseña</Label>
                <div className="relative">
                  <Input
                    id="confirm"
                    type={showConfirm ? "text" : "password"}
                    placeholder="Repite la contraseña"
                    className="h-12 pr-10"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={showConfirm ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    {showConfirm ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
              <Button onClick={resetPassword} disabled={verifying} className="w-full h-12">
                {verifying ? "Actualizando..." : "Cambiar contraseña"}
              </Button>
              <Button
                variant="ghost"
                className="w-full h-12"
                onClick={() => {
                  setCodeSent(false);
                  setCode("");
                }}
              >
                Reenviar código a otro correo
              </Button>
            </div>
          )}
          <Button variant="outline" className="w-full h-12" onClick={() => navigate("/auth")}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Volver al inicio de sesión
          </Button>
        </CardContent>
      </Card>
      <AppFooter variant="public" />
    </div>
  );
};

export default RecoveryCode;
