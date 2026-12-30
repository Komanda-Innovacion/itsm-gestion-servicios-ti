import { lazy, Suspense } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import AppLayout from "./components/layout/AppLayout";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import { InstallPWA } from "./components/pwa/InstallPWA";
import UserbackProvider from "./components/feedback/UserbackProvider";
import useWebVitals from "./hooks/useWebVitals";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const PortalHome = lazy(() => import("./pages/portal/PortalHome"));
const PortalCentroAyuda = lazy(() => import("./pages/portal/CentroAyuda"));
const PortalChat = lazy(() => import("./pages/portal/PortalChat"));
const PortalNuevaSolicitud = lazy(() => import("./pages/portal/NuevaSolicitud"));
const PortalMisSolicitudes = lazy(() => import("./pages/portal/MisSolicitudes"));
const PortalTicketDetail = lazy(() => import("./pages/portal/PortalTicketDetail"));
const PortalAnalytics = lazy(() => import("./pages/portal/PortalAnalytics"));
const Profile = lazy(() => import("./pages/Profile"));
const AssetForm = lazy(() => import("./pages/AssetForm"));
const PurchaseForm = lazy(() => import("./pages/PurchaseForm"));
const FacturasLookup = lazy(() => import("./pages/FacturasLookup"));
const FacturaDetail = lazy(() => import("./pages/FacturaDetail"));
const FacturaConfirmPublic = lazy(() => import("./pages/FacturaConfirmPublic"));
const Auth = lazy(() => import("./pages/Auth"));
const SatisfactionSurvey = lazy(() => import("./pages/SatisfactionSurvey"));
const NewsletterFeedback = lazy(() => import("./pages/NewsletterFeedback"));
const Statistics = lazy(() => import("./pages/Statistics"));
const AssetLookup = lazy(() => import("./pages/AssetLookup"));
const PurchaseLookup = lazy(() => import("./pages/PurchaseLookup"));
const SuppliersDirectory = lazy(() => import("./pages/suppliers/SuppliersDirectory"));
const TonerConsultation = lazy(() => import("./pages/TonerConsultation"));
const MaintenanceHistory = lazy(() => import("./pages/maintenance/MaintenanceHistory"));
const Tickets = lazy(() => import("./pages/helpdesk/Tickets"));
const TicketDetail = lazy(() => import("./pages/helpdesk/TicketDetail"));
const Knowledge = lazy(() => import("./pages/helpdesk/Knowledge"));
const News = lazy(() => import("./pages/helpdesk/News"));
const AIChat = lazy(() => import("./pages/ai-assistant/Chat"));
const AIKnowledgeManagement = lazy(() => import("./pages/ai-assistant/KnowledgeManagement"));
const AIConfig = lazy(() => import("./pages/ai-assistant/AIConfig"));
const AiPlayground = lazy(() => import("./pages/AiPlayground"));
const AIDashboard = lazy(() => import("./pages/ai-assistant/AIDashboard"));
const TonerTracking = lazy(() => import("./pages/TonerTracking"));
const MaintenanceSchedule = lazy(() => import("./pages/maintenance/MaintenanceSchedule"));
const MaintenanceExecution = lazy(() => import("./pages/maintenance/MaintenanceExecution"));
const Newsletters = lazy(() => import("./pages/helpdesk/Newsletters"));
const NewsletterDetail = lazy(() => import("./pages/helpdesk/NewsletterDetail"));
const Settings = lazy(() => import("./pages/Settings"));
const NotFound = lazy(() => import("./pages/NotFound"));
const RecoveryCode = lazy(() => import("./pages/RecoveryCode"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const RemoteAccess = lazy(() => import("./pages/RemoteAccess"));
const MeetingMinutes = lazy(() => import("./pages/meetings/MeetingMinutes"));
const MeetingMinutesNew = lazy(() => import("./pages/meetings/MeetingMinutesNew"));
const MeetingMinutesEdit = lazy(() => import("./pages/meetings/MeetingMinutesEdit"));
const MeetingMinutesDetail = lazy(() => import("./pages/meetings/MeetingMinutesDetail"));
const MeetingSeries = lazy(() => import("./pages/meetings/MeetingSeries"));
const MeetingTemplates = lazy(() => import("./pages/meetings/MeetingTemplates"));
const AcuerdosDashboard = lazy(() => import("./pages/acuerdos/AcuerdosDashboard"));
const AcuerdosList = lazy(() => import("./pages/acuerdos/AcuerdosList"));
const AcuerdosDetail = lazy(() => import("./pages/acuerdos/AcuerdosDetail"));
const AcuerdosNew = lazy(() => import("./pages/acuerdos/AcuerdosNew"));
const AcuerdosEdit = lazy(() => import("./pages/acuerdos/AcuerdosEdit"));
const AcuerdosExecutive = lazy(() => import("./pages/acuerdos/AcuerdosExecutive"));
const AcuerdosCumplimientoMinutas = lazy(
  () => import("./pages/acuerdos/AcuerdosCumplimientoMinutas"),
);
const EosDashboard = lazy(() => import("./pages/eos/EosDashboard"));
const EosVtoPage = lazy(() => import("./pages/eos/EosVtoPage"));
const EosRocksPage = lazy(() => import("./pages/eos/EosRocksPage"));
const EosScorecardPage = lazy(() => import("./pages/eos/EosScorecardPage"));
const EosIssuesPage = lazy(() => import("./pages/eos/EosIssuesPage"));
const EosL10Page = lazy(() => import("./pages/eos/EosL10Page"));
const EosAsientosPage = lazy(() => import("./pages/eos/EosAsientosPage"));
const AssetDetail = lazy(() => import("./pages/assets/AssetDetail"));
const TransferList = lazy(() => import("./pages/transfers/TransferList"));
const NewTransfer = lazy(() => import("./pages/transfers/NewTransfer"));
const PendingApprovals = lazy(() => import("./pages/transfers/PendingApprovals"));
const TransferDetail = lazy(() => import("./pages/transfers/TransferDetail"));
const DailyActivityReports = lazy(() => import("./pages/reports/DailyActivityReports"));
const DailyActivityReportEditor = lazy(() => import("./pages/reports/DailyActivityReportEditor"));
const WeeklyActivityReports = lazy(() => import("./pages/reports/WeeklyActivityReports"));
const QuizGamesAdmin = lazy(() => import("./pages/quiz/QuizGamesAdmin"));
const QuizBuilder = lazy(() => import("./pages/quiz/QuizBuilder"));
const QuizResults = lazy(() => import("./pages/quiz/QuizResults"));
const MyQuizzes = lazy(() => import("./pages/quiz/MyQuizzes"));
const QuizPlay = lazy(() => import("./pages/quiz/QuizPlay"));
const PublicQuiz = lazy(() => import("./pages/PublicQuiz"));
const VaultPage = lazy(() =>
  import("./pages/vault/VaultPage").then((m) => ({ default: m.VaultPageWithProvider })),
);
const EndpointsDashboard = lazy(() => import("./pages/endpoints/EndpointsDashboard"));
const EndpointsInventory = lazy(() => import("./pages/endpoints/EndpointsInventory"));
const EndpointDetail = lazy(() => import("./pages/endpoints/EndpointDetail"));
const EndpointsUpdates = lazy(() => import("./pages/endpoints/EndpointsUpdates"));
const EndpointsHealth = lazy(() => import("./pages/endpoints/EndpointsHealth"));
const EndpointsSecurity = lazy(() => import("./pages/endpoints/EndpointsSecurity"));
const EndpointsStats = lazy(() => import("./pages/endpoints/EndpointsStats"));
const EndpointsRules = lazy(() => import("./pages/endpoints/EndpointsRules"));
const EndpointsAudit = lazy(() => import("./pages/endpoints/EndpointsAudit"));
const MonitoreoLatencia = lazy(() => import("./pages/monitoreo/MonitoreoLatencia"));

// Gestión de servicios
const ServiciosDashboard = lazy(() => import("./pages/servicios/ServiciosDashboard"));
const Suscripciones = lazy(() => import("./pages/servicios/Suscripciones"));
const SuscripcionForm = lazy(() => import("./pages/servicios/SuscripcionForm"));
const SuscripcionDetail = lazy(() => import("./pages/servicios/SuscripcionDetail"));
const ProximosVencimientos = lazy(() => import("./pages/servicios/ProximosVencimientos"));
const HistorialPagos = lazy(() => import("./pages/servicios/HistorialPagos"));
const Proveedores = lazy(() => import("./pages/servicios/Proveedores"));
const NotificacionesServicios = lazy(() => import("./pages/servicios/NotificacionesServicios"));
const ServiciosConfig = lazy(() => import("./pages/servicios/ServiciosConfig"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60, // 1 minuto
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function PageLoader() {
  return (
    <div className="flex h-screen w-full items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
    </div>
  );
}

const App = () => {
  useWebVitals();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <TooltipProvider>
          <Sonner />
          <BrowserRouter>
            <AuthProvider>
              <UserbackProvider />
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/recovery-code" element={<RecoveryCode />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/encuesta" element={<SatisfactionSurvey />} />
                  <Route path="/newsletter-feedback" element={<NewsletterFeedback />} />
                  <Route path="/facturas/confirmar" element={<FacturaConfirmPublic />} />
                  <Route path="/trivia-publica" element={<PublicQuiz />} />

                  {/* Rutas protegidas - requieren autenticación */}
                  <Route element={<ProtectedRoute />}>
                    <Route element={<AppLayout />}>
                      <Route path="/" element={<Dashboard />} />
                      <Route path="/portal" element={<PortalHome />} />
                      <Route path="/portal/centro-ayuda" element={<PortalCentroAyuda />} />
                      <Route
                        path="/portal/centro-ayuda/categoria/:categoria"
                        element={<PortalCentroAyuda />}
                      />
                      <Route path="/portal/chat" element={<PortalChat />} />
                      <Route path="/portal/nueva-solicitud" element={<PortalNuevaSolicitud />} />
                      <Route path="/portal/mis-solicitudes" element={<PortalMisSolicitudes />} />
                      <Route path="/portal/solicitud/:id" element={<PortalTicketDetail />} />{" "}
                      <Route path="/perfil" element={<Profile />} />
                      <Route path="/estadisticas" element={<Statistics />} />
                      <Route path="/activos" element={<AssetLookup />} />
                      <Route path="/activos/:id" element={<AssetDetail />} />
                      <Route path="/inventory/transfers" element={<TransferList />} />
                      <Route path="/inventory/transfers/:id" element={<TransferDetail />} />
                      <Route path="/consulta-compras" element={<PurchaseLookup />} />
                      <Route path="/proveedores" element={<SuppliersDirectory />} />
                      <Route path="/consulta-toners" element={<TonerConsultation />} />
                      <Route path="/mantenimiento/historial" element={<MaintenanceHistory />} />
                      <Route path="/helpdesk/tickets" element={<Tickets />} />
                      <Route path="/helpdesk/tickets/:id" element={<TicketDetail />} />
                      <Route path="/helpdesk/knowledge" element={<Knowledge />} />
                      <Route path="/helpdesk/news" element={<News />} />
                      <Route path="/trivias" element={<MyQuizzes />} />
                      <Route path="/trivias/:id/jugar" element={<QuizPlay />} />
                      <Route path="/ai-assistant/chat" element={<AIChat />} />
                      <Route path="/ai-assistant/knowledge" element={<AIKnowledgeManagement />} />
                      <Route path="/ai-assistant/dashboard" element={<AIDashboard />} />
                      <Route path="/ai-assistant/config" element={<AIConfig />} />
                      <Route path="/equipos/remoto" element={<RemoteAccess />} />
                      <Route path="/endpoints" element={<EndpointsDashboard />} />
                      <Route path="/endpoints/inventario" element={<EndpointsInventory />} />
                      <Route path="/endpoints/actualizaciones" element={<EndpointsUpdates />} />
                      <Route path="/endpoints/salud" element={<EndpointsHealth />} />
                      <Route path="/endpoints/seguridad" element={<EndpointsSecurity />} />
                      <Route path="/endpoints/estadisticas" element={<EndpointsStats />} />
                      <Route path="/endpoints/:id" element={<EndpointDetail />} />
                      <Route path="/gestion/minutas" element={<MeetingMinutes />} />
                      <Route path="/gestion/minutas/nueva" element={<MeetingMinutesNew />} />
                      <Route path="/gestion/minutas/:id" element={<MeetingMinutesDetail />} />
                      <Route path="/gestion/minutas/:id/editar" element={<MeetingMinutesEdit />} />
                      <Route path="/gestion/series" element={<MeetingSeries />} />
                      <Route path="/gestion/plantillas" element={<MeetingTemplates />} />
                      <Route path="/gestion/acuerdos" element={<AcuerdosList />} />
                      <Route path="/gestion/acuerdos/nuevo" element={<AcuerdosNew />} />
                      <Route path="/gestion/acuerdos/:id" element={<AcuerdosDetail />} />
                      <Route path="/gestion/acuerdos/:id/editar" element={<AcuerdosEdit />} />
                      <Route path="/gestion/acuerdos/dashboard" element={<AcuerdosDashboard />} />
                      <Route path="/gestion/acuerdos/ejecutivo" element={<AcuerdosExecutive />} />
                      <Route
                        path="/gestion/acuerdos/cumplimiento-minutas"
                        element={<AcuerdosCumplimientoMinutas />}
                      />
                      <Route path="/gestion/eos" element={<EosDashboard />} />
                      <Route path="/gestion/eos/scorecard" element={<EosScorecardPage />} />
                      <Route path="/gestion/eos/rocks" element={<EosRocksPage />} />
                      <Route path="/gestion/eos/issues" element={<EosIssuesPage />} />
                      <Route path="/gestion/eos/l10" element={<EosL10Page />} />
                      <Route path="/gestion/eos/l10/:id" element={<EosL10Page />} />
                      <Route path="/gestion/eos/asientos" element={<EosAsientosPage />} />
                      <Route path="/gestion/eos/vto" element={<EosVtoPage />} />
                      {/* Gestión de servicios: consulta para todos los roles */}
                      <Route path="/servicios" element={<ServiciosDashboard />} />
                      <Route path="/servicios/suscripciones" element={<Suscripciones />} />
                      <Route path="/servicios/suscripciones/:id" element={<SuscripcionDetail />} />
                      <Route path="/servicios/vencimientos" element={<ProximosVencimientos />} />
                      <Route path="/servicios/pagos" element={<HistorialPagos />} />
                      <Route path="/servicios/proveedores" element={<Proveedores />} />
                      <Route
                        path="/servicios/notificaciones"
                        element={<NotificacionesServicios />}
                      />
                    </Route>
                  </Route>

                  {/* Rutas de edición - requieren admin o técnico */}
                  <Route
                    element={<ProtectedRoute requireEditPermission={true} allowReadOnly={false} />}
                  >
                    <Route element={<AppLayout />}>
                      <Route path="/activos/nuevo" element={<AssetForm />} />
                      <Route path="/compras" element={<PurchaseForm />} />
                      <Route path="/toners" element={<TonerTracking />} />
                      <Route path="/mantenimiento/programar" element={<MaintenanceSchedule />} />
                      <Route
                        path="/mantenimiento/ejecutar/:id"
                        element={<MaintenanceExecution />}
                      />
                      <Route path="/inventory/transfers/new" element={<NewTransfer />} />
                      <Route path="/reportes" element={<DailyActivityReports />} />
                      <Route path="/reportes/editar" element={<DailyActivityReportEditor />} />
                      <Route path="/reportes/semanales" element={<WeeklyActivityReports />} />
                      {/* Gestión de servicios: alta/edición (admin/owner/tecnico) */}
                      <Route path="/servicios/suscripciones/nuevo" element={<SuscripcionForm />} />
                      <Route
                        path="/servicios/suscripciones/:id/editar"
                        element={<SuscripcionForm />}
                      />
                    </Route>
                  </Route>

                  {/* Rutas de administrador - requieren rol admin u owner
                      (paridad de acceso: owner = admin + AI Playground). */}
                  <Route element={<ProtectedRoute requireAdmin={true} allowReadOnly={false} />}>
                    <Route element={<AppLayout />}>
                      <Route path="/helpdesk/newsletters" element={<Newsletters />} />
                      <Route path="/helpdesk/newsletters/:id" element={<NewsletterDetail />} />
                      <Route path="/facturas" element={<FacturasLookup />} />
                      <Route path="/facturas/:id" element={<FacturaDetail />} />
                      <Route path="/portal/analitica" element={<PortalAnalytics />} />
                      <Route path="/endpoints/reglas" element={<EndpointsRules />} />
                      <Route path="/endpoints/auditoria" element={<EndpointsAudit />} />
                      <Route path="/inventory/transfers/pending" element={<PendingApprovals />} />
                      {/* Configuración del módulo de servicios (admin/owner) */}
                      <Route path="/servicios/configuracion" element={<ServiciosConfig />} />
                      <Route path="/gestion/trivias" element={<QuizGamesAdmin />} />
                      <Route path="/gestion/trivias/nueva" element={<QuizBuilder />} />
                      <Route path="/gestion/trivias/:id/editar" element={<QuizBuilder />} />
                      <Route path="/gestion/trivias/:id/resultados" element={<QuizResults />} />
                      <Route path="/boveda" element={<VaultPage />} />
                    </Route>
                  </Route>

                  {/* Configuración - admin u owner (paridad de acceso: owner =
                      admin + AI Playground); restricciones owner (no cambiar
                      roles de owner, jamás su propio rol) se controlan dentro. */}
                  <Route element={<ProtectedRoute requireAdmin={true} allowOwner={true} />}>
                    <Route element={<AppLayout />}>
                      <Route path="/configuracion" element={<Settings />} />
                    </Route>
                  </Route>

                  {/* Rutas de owner - exclusivas del propietario funcional del sistema
                      (admin NO accede al playground). Placeholder: el AI Playground
                      real se implementa en una fase posterior. */}
                  <Route element={<ProtectedRoute requireOwner={true} allowReadOnly={false} />}>
                    <Route element={<AppLayout />}>
                      <Route path="/ai-playground" element={<AiPlayground />} />
                      {/* Monitoreo de latencia (OpenTelemetry): exclusivo del owner. */}
                      <Route path="/monitoreo" element={<MonitoreoLatencia />} />
                    </Route>
                  </Route>

                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
              <InstallPWA />
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
