import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { ArrowRight, Boxes, Check, ClipboardList, Headset, LayoutDashboard, LoaderCircle, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useRateLimit } from "@/hooks/useRateLimit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { platformIdentityService, IDENTIDAD_PRODUCTO } from "@/services/platformIdentityService";

const MARCA = "Komanda";
const RESEND_WAIT = 60;
const FRASE_PRINCIPAL = "Tecnología conectada. Operaciones bajo control.";
const ECOSISTEMA = [
  { nombre: "Soporte", icono: Headset },
  { nombre: "Gestión", icono: ClipboardList },
  { nombre: "Activos", icono: Boxes },
  { nombre: "IA", icono: Sparkles },
];
const POSICIONES_ECOSISTEMA = [
  "col-start-2 row-start-1",
  "col-start-1 row-start-2",
  "col-start-3 row-start-2",
  "col-start-2 row-start-3",
];
const CLASE_BOTON_PRIMARIO =
  "h-14 w-full gap-2 rounded-xl bg-indigo-600 text-base font-medium text-white shadow-[0_10px_24px_-14px_rgba(79,70,229,0.9)] transition-shadow hover:bg-indigo-500 hover:shadow-[0_14px_30px_-14px_rgba(79,70,229,0.9)] focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14] disabled:opacity-80";
const CLASE_INPUT =
  "h-14 rounded-xl border-white/[0.08] bg-[#131722] text-slate-100 placeholder:text-slate-500 shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

function MarcaKomanda() {
  return (
    <div className="flex shrink-0 items-center gap-3" aria-label={`${MARCA}, ${IDENTIDAD_PRODUCTO.nombreComercial}`}>
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-950/50"
        aria-hidden="true"
      >
        <LayoutDashboard className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <div className="text-xl font-semibold tracking-tight text-slate-50">{MARCA}</div>
        <div className="mt-0.5 text-xs text-slate-400">{IDENTIDAD_PRODUCTO.nombreComercial}</div>
      </div>
    </div>
  );
}

function VisualizacionOperativa() {
  return (
    <div
      className="relative mx-auto w-full max-w-[420px]"
      role="group"
      aria-label={`Ecosistema conectado de ${MARCA}`}
    >
      <div
        className="pointer-events-none absolute inset-[6%] rounded-[2.5rem] border border-white/[0.08]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-[22%] rounded-full border border-white/[0.06]"
        aria-hidden="true"
      />
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        {[
          [50, 15],
          [15, 50],
          [85, 50],
          [50, 85],
        ].map(([x, y]) => (
          <line
            key={`${x}-${y}`}
            x1="50"
            y1="50"
            x2={x}
            y2={y}
            stroke="rgb(129 140 248)"
            strokeOpacity=".3"
            strokeWidth=".5"
            strokeDasharray="1.5 2"
          />
        ))}
      </svg>

      <div className="relative z-10 grid aspect-square grid-cols-3 grid-rows-3 place-items-center gap-2">
        {ECOSISTEMA.map(({ nombre, icono: Icono }, indice) => (
          <div
            key={nombre}
            role="img"
            aria-label={nombre}
            className={`${POSICIONES_ECOSISTEMA[indice]} flex w-full max-w-[124px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#131722] px-2 py-3 text-center shadow-[0_18px_50px_-30px_rgba(0,0,0,0.9)] sm:flex-row sm:gap-2.5 sm:px-3 sm:text-left`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-400">
              <Icono className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium leading-tight text-slate-200 sm:text-xs">
              {nombre}
            </span>
          </div>
        ))}

        <div
          aria-hidden="true"
          className="col-start-2 row-start-2 flex aspect-square w-full max-w-[108px] items-center justify-center rounded-[1.75rem] border border-indigo-500/30 bg-[#131722] shadow-[0_24px_70px_-30px_rgba(79,70,229,0.75)]"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-950/50">
            <LayoutDashboard className="h-5 w-5" />
          </div>
        </div>
      </div>
    </div>
  );
}

const Auth: React.FC = () => {
  const { user, requestAccessCode, signInWithCode } = useAuth();
  const navigate = useNavigate();
  const { data: identidad } = useQuery({
    queryKey: ["identidad-plataforma"],
    queryFn: () => platformIdentityService.obtener(),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const loginRateLimit = useRateLimit("login");

  useEffect(() => {
    const tituloAnterior = document.title;
    document.title = `Iniciar sesión · ${MARCA}`;
    return () => {
      document.title = tituloAnterior;
    };
  }, []);

  useEffect(() => {
    if (user) navigate("/");
  }, [user, navigate]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setInterval(() => setResendIn((anterior) => Math.max(anterior - 1, 0)), 1000);
    return () => window.clearInterval(timer);
  }, [resendIn]);

  const enviarCodigo = async () => {
    const limite = loginRateLimit.checkRateLimit();
    if (!limite.allowed) {
      setLoginError(limite.error || "Demasiados intentos. Espera antes de continuar.");
      return;
    }
    setIsSending(true);
    setLoginError("");
    try {
      await requestAccessCode(email);
      loginRateLimit.recordSuccess();
      setResendIn(RESEND_WAIT);
      setStep("code");
    } catch (error) {
      loginRateLimit.recordFailure();
      const mensaje = error instanceof Error ? error.message : "No se pudo enviar el código.";
      const intentos = loginRateLimit.maxAttempts - loginRateLimit.attempts - 1;
      setLoginError(`${mensaje} Intentos restantes: ${Math.max(0, intentos)}.`);
    } finally {
      setIsSending(false);
    }
  };

  const verificarCodigo = async () => {
    const limite = loginRateLimit.checkRateLimit();
    if (!limite.allowed) {
      setLoginError(limite.error || "Demasiados intentos. Espera antes de continuar.");
      return;
    }
    setIsVerifying(true);
    setLoginError("");
    try {
      await signInWithCode(email, code);
      loginRateLimit.recordSuccess();
    } catch (error) {
      loginRateLimit.recordFailure();
      const mensaje = error instanceof Error ? error.message : "Código inválido o expirado.";
      const intentos = loginRateLimit.maxAttempts - loginRateLimit.attempts - 1;
      setLoginError(`${mensaje} Intentos restantes: ${Math.max(0, intentos)}.`);
    } finally {
      setIsVerifying(false);
    }
  };

  const frase = identidad?.frase_institucional?.trim() || FRASE_PRINCIPAL;

  return (
    <main className="flex min-h-[100svh] flex-col bg-[#0B0E14] text-slate-100 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(390px,1fr)]">
      <section className="relative hidden min-h-[100svh] flex-col overflow-hidden border-r border-white/[0.06] bg-[#0B0E14] px-[clamp(2.5rem,5vw,5rem)] py-8 lg:flex">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_48%,rgba(79,70,229,0.12),transparent_48%)]" />
        <div className="pointer-events-none absolute -left-28 bottom-[-240px] h-[420px] w-[420px] rounded-full border border-indigo-500/10" />
        <header className="relative z-10 flex items-center justify-between gap-4">
          <MarcaKomanda />
        </header>

        <div className="relative z-10 my-auto grid items-center gap-8 py-10 lg:grid-cols-[1.25fr_.75fr] lg:gap-6 lg:py-6">
          <div className="max-w-[440px]">
            <h1 aria-label={frase} className="max-w-[440px] text-[clamp(2rem,3.15vw,2.875rem)] font-bold leading-[0.94] tracking-[-0.035em] text-slate-50">
              {frase === FRASE_PRINCIPAL ? (
                <>
                  <span className="block">Tecnología</span>
                  <span className="block">conectada.</span>
                  <span className="block">Operaciones bajo</span>
                  <span className="block">control.</span>
                </>
              ) : frase}
            </h1>
            <div className="mt-5 h-1 w-14 rounded-full bg-indigo-500" />
            <p className="mt-4 max-w-md text-[1.05rem] leading-relaxed text-slate-400 sm:text-lg">
              Una plataforma centralizada para gestionar servicios, infraestructura y soporte tecnológico.
            </p>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 sm:gap-x-4">
              {ECOSISTEMA.map(({ nombre, icono: Icono }) => (
                <div key={nombre} className="flex items-center gap-2 text-[13px] font-medium text-slate-300">
                  <Icono className="h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />
                  {nombre}
                </div>
              ))}
            </div>
          </div>
          <div className="hidden lg:block">
            <VisualizacionOperativa />
          </div>
        </div>
      </section>

      <section className="flex min-h-[100svh] flex-col justify-center bg-[#0B0E14] px-5 py-10 sm:px-10 lg:px-[clamp(2rem,3.2vw,3.25rem)]">
        <div className="mx-auto w-full max-w-[460px]">
          <div className="mb-8 lg:hidden">
            <MarcaKomanda />
          </div>
          <div className="mb-8">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/20 bg-indigo-500/10 text-indigo-400">
              <ShieldCheck className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-slate-50 sm:text-[2rem]">Bienvenido a Komanda</h2>
            <p className="mt-3 text-base text-slate-400">Accede a su plataforma de gestión tecnológica.</p>
          </div>

          <form aria-busy={isSending || isVerifying} className="space-y-6" onSubmit={(evento) => { evento.preventDefault(); void (step === "email" ? enviarCodigo() : verificarCodigo()); }}>
            {loginError && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive dark:text-red-400">{loginError}</div>}
            {step === "email" ? <>
              <div className="space-y-2">
                <Label htmlFor="correo" className="font-semibold text-slate-200">Correo electrónico</Label>
                <div className="relative"><Mail className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" aria-hidden="true" /><Input id="correo" type="email" autoComplete="email" required placeholder="correo@ejemplo.com" className={`${CLASE_INPUT} pl-11 text-base`} value={email} onChange={(evento) => setEmail(evento.target.value)} /></div>
              </div>
              <Button type="submit" className={CLASE_BOTON_PRIMARIO} disabled={isSending || !email || loginRateLimit.isLocked}>
                {isSending ? <><LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />Enviando código…</> : loginRateLimit.isLocked ? `Espera ${loginRateLimit.remainingTime}s` : <>Enviar código de acceso <ArrowRight className="h-4 w-4" /></>}
              </Button>
            </> : <>
              <div className="space-y-2">
                <Label htmlFor="codigo" className="font-semibold text-slate-200">Código de verificación</Label>
                <Input id="codigo" type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={8} placeholder="00000000" className={`${CLASE_INPUT} text-center text-2xl font-semibold tracking-[.45em]`} value={code} onChange={(evento) => setCode(evento.target.value.replace(/[^0-9]/g, "").slice(0, 8))} />
                <p role="status" aria-live="polite" className="text-sm text-slate-400">Enviamos un código a <span className="font-medium text-slate-200">{email}</span></p>
              </div>
              <Button type="submit" className={CLASE_BOTON_PRIMARIO} disabled={isVerifying || code.length !== 8 || loginRateLimit.isLocked}>
                {isVerifying ? <><LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />Verificando…</> : <>Verificar y acceder <Check className="h-4 w-4" /></>}
              </Button>
              <div className="flex items-center justify-between gap-3 text-sm">
                <Button type="button" variant="ghost" className="-ml-2 px-2 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:ring-indigo-500/60" onClick={() => { setStep("email"); setCode(""); setLoginError(""); }}>Cambiar correo</Button>
                <Button type="button" variant="ghost" className="-mr-2 px-2 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:ring-indigo-500/60" disabled={resendIn > 0 || isSending} onClick={() => void enviarCodigo()}>{resendIn > 0 ? `Reenviar en ${resendIn}s` : "Reenviar código"}</Button>
              </div>
            </>}
          </form>

          <div className="my-7 border-t border-white/[0.06]" />
          <footer className="mt-9 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>{MARCA} · {IDENTIDAD_PRODUCTO.nombreComercial}</span>
          </footer>
        </div>
      </section>
    </main>
  );
};


export default Auth;
