import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { ArrowRight, Building2, Boxes, Check, Headset, Laptop, LoaderCircle, Mail, Monitor, Server, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useRateLimit } from "@/hooks/useRateLimit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { platformIdentityService, IDENTIDAD_PRODUCTO } from "@/services/platformIdentityService";

const RESEND_WAIT = 60;
const FRASE_PRINCIPAL = "Tecnología conectada. Operaciones bajo control.";
const SERVICIOS = [
  { nombre: "Soporte", icono: Headset },
  { nombre: "Inventario", icono: Boxes },
  { nombre: "Infraestructura", icono: Monitor },
  { nombre: "Servicios", icono: Server },
];

function MarcaITSM() {
  return (
    <div className="flex shrink-0 items-center gap-3" aria-label="ITSM, Gestión de Servicios de TI">
      <div className="grid h-11 w-11 grid-cols-2 gap-1.5 text-primary" aria-hidden="true">
        {[0, 1, 2, 3].map((celda) => <span key={celda} className="rounded-[5px] border-[3px] border-current" />)}
      </div>
      <span className="h-11 w-px bg-border" />
      <div className="leading-tight">
        <div className="text-[1.7rem] font-bold leading-none tracking-tight">{IDENTIDAD_PRODUCTO.nombre}</div>
        <div className="mt-1 text-sm text-muted-foreground">{IDENTIDAD_PRODUCTO.nombreComercial}</div>
      </div>
    </div>
  );
}

function VisualizacionOperativa() {
  const nodos = [
    { icono: Laptop, etiqueta: "Endpoints", x: 280, y: 74, clase: "left-1/2 top-[17.6%]" },
    { icono: Building2, etiqueta: "Infraestructura", x: 112, y: 160, clase: "left-[20%] top-[38.1%]" },
    { icono: Server, etiqueta: "Servidores", x: 448, y: 160, clase: "left-[80%] top-[38.1%]" },
    { icono: Boxes, etiqueta: "Inventario", x: 145, y: 330, clase: "left-[25.9%] top-[78.6%]" },
    { icono: Headset, etiqueta: "Help Desk", x: 415, y: 330, clase: "left-[74.1%] top-[78.6%]" },
  ];
  const [nodoEnfocado, setNodoEnfocado] = useState<string | null>(null);
  const [nodoBajoPuntero, setNodoBajoPuntero] = useState<string | null>(null);
  const nodoActivo = nodoEnfocado || nodoBajoPuntero;

  return (
    <div className="relative mx-auto aspect-[1.35/1] w-full max-w-[640px]" role="group" aria-label="Diagrama de infraestructura conectada">
      <svg className="absolute inset-0 h-full w-full text-primary" viewBox="0 0 560 420" fill="none" aria-hidden="true">
        <circle cx="280" cy="210" r="142" stroke="currentColor" strokeOpacity=".08" className="animate-[pulse_3s_ease-in-out_infinite]" />
        <circle cx="280" cy="210" r="112" stroke="currentColor" strokeOpacity=".06" className="animate-[pulse_4s_ease-in-out_infinite]" />
        {nodos.map(({ etiqueta, x, y }) => {
          const activo = nodoActivo === etiqueta;
          return (
            <g key={etiqueta}>
              <path d={`M280 210 ${x} ${y}`} stroke="currentColor" strokeOpacity={activo ? ".9" : ".28"} strokeWidth={activo ? "2.8" : "2"} className="transition-[stroke-opacity,stroke-width] duration-200 ease-out motion-reduce:transition-none" />
              <path d={`M280 210 ${x} ${y}`} stroke="currentColor" strokeOpacity={activo ? ".95" : ".65"} strokeDasharray="3 11" strokeWidth="2" className="animate-[dash_flow_2.5s_linear_infinite] motion-reduce:animation-none transition-[stroke-opacity] duration-200 ease-out motion-reduce:transition-none" />
              <circle cx={x} cy={y} r={activo ? "7" : "6"} fill="currentColor" fillOpacity={activo ? ".95" : ".78"} className="animate-[pulse_2s_ease-in-out_infinite] motion-reduce:animation-none" />
            </g>
          );
        })}
      </svg>
      {nodos.map(({ icono: Icono, etiqueta, clase }) => (
        <div
          key={etiqueta}
          role="img"
          aria-label={etiqueta}
          tabIndex={0}
          onMouseEnter={() => setNodoBajoPuntero(etiqueta)}
          onMouseLeave={() => setNodoBajoPuntero(null)}
          onFocus={() => setNodoEnfocado(etiqueta)}
          onBlur={() => setNodoEnfocado(null)}
          className={`group/nodo absolute z-10 flex h-[clamp(3rem,3.5vw,3.75rem)] w-[clamp(3rem,4.3vw,4rem)] -translate-x-1/2 -translate-y-1/2 cursor-default items-center justify-center rounded-2xl border border-border/80 bg-card text-foreground shadow-[0_14px_36px_-22px_hsl(var(--foreground)/.5)] outline-none transition-[transform,box-shadow,border-color] duration-200 hover:scale-[1.035] hover:border-primary/50 hover:shadow-[0_18px_38px_-20px_hsl(var(--primary)/.4)] focus-visible:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none ${clase}`}
        >
          <Icono className="h-[clamp(1.375rem,2vw,1.75rem)] w-[clamp(1.375rem,2vw,1.75rem)] stroke-[1.7]" aria-hidden="true" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-[calc(100%+9px)] left-1/2 z-30 flex -translate-x-1/2 translate-y-1.5 items-center gap-1.5 whitespace-nowrap rounded-[9px] border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground opacity-0 shadow-md transition-[opacity,transform] duration-200 ease-out group-hover/nodo:translate-y-0 group-hover/nodo:opacity-100 group-focus-visible/nodo:translate-y-0 group-focus-visible/nodo:opacity-100 motion-reduce:transform-none motion-reduce:transition-none">
            <Icono className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {etiqueta}
          </span>
        </div>
      ))}
      <div aria-hidden="true" className="absolute left-1/2 top-1/2 z-20 flex h-[clamp(4.5rem,5.2vw,6rem)] w-[clamp(5.25rem,6.4vw,8rem)] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[1.8rem] border border-primary/60 bg-card shadow-[0_22px_75px_-26px_hsl(var(--primary)/.78)]">
        <div className="grid h-[clamp(2rem,2.8vw,2.75rem)] w-[clamp(2rem,2.8vw,2.75rem)] grid-cols-2 gap-1.5 text-primary" aria-hidden="true">
          {[0, 1, 2, 3].map((celda) => <span key={celda} className="rounded-md border-[4px] border-current" />)}
        </div>
      </div>
    </div>
  );
}

const Auth: React.FC = () => {
  const { user, requestAccessCode, signInWithCode } = useAuth();
  const navigate = useNavigate();
  const { resolvedTheme, setTheme } = useTheme();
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
    if (user) navigate("/");
  }, [user, navigate]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setInterval(() => setResendIn((anterior) => Math.max(anterior - 1, 0)), 1000);
    return () => window.clearInterval(timer);
  }, [resendIn]);

  useEffect(() => {
    if (!identidad || localStorage.getItem("theme")) return;
    setTheme(identidad.tema_predeterminado);
  }, [identidad, setTheme]);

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

  const organizacion = identidad?.nombre_organizacion?.trim();
  const frase = identidad?.frase_institucional?.trim() || FRASE_PRINCIPAL;
  const logoRuta = resolvedTheme === "dark" ? identidad?.logo_oscuro || identidad?.logo_claro : identidad?.logo_oscuro || identidad?.logo_claro;
  const logoOrganizacion = platformIdentityService.urlLogotipo(logoRuta, identidad?.actualizado_en);

  return (
    <main className="flex min-h-[100svh] flex-col bg-background text-foreground lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(390px,1fr)]">
      <section className="order-2 relative flex min-h-[310px] flex-col overflow-hidden border-t border-border px-6 py-8 sm:px-10 lg:order-none lg:min-h-[100svh] lg:border-r lg:border-t-0 lg:px-[clamp(2.5rem,5vw,5rem)] lg:py-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_48%,hsl(var(--primary)/.12),transparent_48%)]" />
        <div className="pointer-events-none absolute -left-28 bottom-[-240px] h-[420px] w-[420px] rounded-full border border-primary/10" />
        <header className="relative z-10 hidden flex-wrap items-center justify-between gap-4 lg:flex">
          <MarcaITSM />
          {(organizacion || logoOrganizacion) && <div className="flex min-w-0 items-center gap-3 border-l border-border pl-4 sm:pl-6">
            {logoOrganizacion && <img src={logoOrganizacion} alt={`Logotipo de ${organizacion || "la organización"}`} className="max-h-10 max-w-32 shrink-0 object-contain !aspect-auto !bg-transparent" />}
            {organizacion && <span className="truncate text-sm font-semibold leading-tight sm:text-base">{organizacion}</span>}
          </div>}
        </header>

        <div className="relative z-10 my-auto grid items-center gap-8 py-10 lg:grid-cols-[1.25fr_.75fr] lg:gap-4 lg:py-6">
          <div className="max-w-[440px]">
            <h1 aria-label={frase} className="max-w-[440px] text-[clamp(2rem,3.15vw,2.875rem)] font-bold leading-[0.94] tracking-[-0.035em] text-foreground">
              {frase === FRASE_PRINCIPAL ? (
                <>
                  <span className="block">Tecnología</span>
                  <span className="block">conectada.</span>
                  <span className="block">Operaciones bajo</span>
                  <span className="block">control.</span>
                </>
              ) : frase}
            </h1>
            <div className="mt-5 h-1 w-14 rounded-full bg-primary" />
            <p className="mt-4 max-w-md text-[1.05rem] leading-relaxed text-muted-foreground sm:text-lg">Una plataforma centralizada para gestionar servicios, infraestructura y soporte tecnológico.</p>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 sm:gap-x-3">
              {SERVICIOS.map(({ nombre, icono: Icono }) => <div key={nombre} className="flex items-center gap-2 text-[13px] font-medium"><Icono className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{nombre}</div>)}
            </div>
          </div>
          <div className="hidden lg:block"><VisualizacionOperativa /></div>
        </div>

      </section>

      <section className="order-1 flex min-h-[100svh] flex-col justify-center px-5 py-10 sm:px-10 lg:order-none lg:min-h-[100svh] lg:px-[clamp(2rem,3.2vw,3.25rem)]">
        <div className="mx-auto w-full max-w-[460px]">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:hidden">
            <MarcaITSM />
            {(organizacion || logoOrganizacion) && <span className="ml-auto flex min-w-0 max-w-[70%] flex-col items-end justify-center gap-1">
              {logoOrganizacion && <img src={logoOrganizacion} alt={`Logotipo de ${organizacion || "la organización"}`} className="max-h-8 max-w-28 shrink-0 object-contain !aspect-auto !bg-transparent" />}
              {organizacion && <span className="max-w-full truncate text-sm font-semibold leading-tight">{organizacion}</span>}
            </span>}
          </div>
          <div className="mb-8">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ShieldCheck className="h-7 w-7" aria-hidden="true" /></div>
            <h2 className="text-3xl font-bold tracking-tight sm:text-[2rem]">Bienvenido a {IDENTIDAD_PRODUCTO.nombre}</h2>
            <p className="mt-3 text-base text-muted-foreground">Accede a su plataforma de gestión tecnológica.</p>
          </div>

          <form aria-busy={isSending || isVerifying} className="space-y-6" onSubmit={(evento) => { evento.preventDefault(); void (step === "email" ? enviarCodigo() : verificarCodigo()); }}>
            {loginError && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive dark:text-red-400">{loginError}</div>}
            {step === "email" ? <>
              <div className="space-y-2">
                <Label htmlFor="correo" className="font-semibold">Correo electrónico</Label>
                <div className="relative"><Mail className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input id="correo" type="email" autoComplete="email" required placeholder="correo@ejemplo.com" className="h-14 rounded-xl pl-11 text-base shadow-sm" value={email} onChange={(evento) => setEmail(evento.target.value)} /></div>
              </div>
              <Button type="submit" className="h-14 w-full gap-2 rounded-xl text-base font-semibold text-slate-950 shadow-[0_10px_24px_-14px_hsl(var(--primary)/.9)] transition-shadow hover:shadow-[0_14px_30px_-14px_hsl(var(--primary)/.9)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-80" disabled={isSending || !email || loginRateLimit.isLocked}>
                {isSending ? <><LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />Enviando código…</> : loginRateLimit.isLocked ? `Espera ${loginRateLimit.remainingTime}s` : <>Enviar código de acceso <ArrowRight className="h-4 w-4" /></>}
              </Button>
            </> : <>
              <div className="space-y-2">
                <Label htmlFor="codigo">Código de verificación</Label>
                <Input id="codigo" type="text" inputMode="numeric" autoComplete="one-time-code" required maxLength={8} placeholder="00000000" className="h-14 rounded-xl text-center text-2xl font-semibold tracking-[.45em] shadow-sm" value={code} onChange={(evento) => setCode(evento.target.value.replace(/[^0-9]/g, "").slice(0, 8))} />
                <p role="status" aria-live="polite" className="text-sm text-muted-foreground">Enviamos un código a <span className="font-medium text-foreground">{email}</span></p>
              </div>
              <Button type="submit" className="h-14 w-full gap-2 rounded-xl text-base font-semibold text-slate-950 shadow-[0_10px_24px_-14px_hsl(var(--primary)/.9)] transition-shadow hover:shadow-[0_14px_30px_-14px_hsl(var(--primary)/.9)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-80" disabled={isVerifying || code.length !== 8 || loginRateLimit.isLocked}>
                {isVerifying ? <><LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />Verificando…</> : <>Verificar y acceder <Check className="h-4 w-4" /></>}
              </Button>
              <div className="flex items-center justify-between gap-3 text-sm">
                <Button type="button" variant="ghost" className="-ml-2 px-2 hover:bg-muted hover:text-foreground" onClick={() => { setStep("email"); setCode(""); setLoginError(""); }}>Cambiar correo</Button>
                <Button type="button" variant="ghost" className="-mr-2 px-2 hover:bg-muted hover:text-foreground" disabled={resendIn > 0 || isSending} onClick={() => void enviarCodigo()}>{resendIn > 0 ? `Reenviar en ${resendIn}s` : "Reenviar código"}</Button>
              </div>
            </>}
          </form>

          <div className="my-7 border-t border-border" />
          <footer className="mt-9 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{IDENTIDAD_PRODUCTO.nombre} — {IDENTIDAD_PRODUCTO.nombreComercial}</span>
          </footer>
        </div>
      </section>
    </main>
  );
};


export default Auth;
