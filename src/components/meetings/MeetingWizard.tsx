import { useState, useEffect, useRef, useCallback } from "react";
import { useForm, FormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { meetingMinuteSchema } from "@/schemas/meetingMinuteSchema";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { BasicInfoStep } from "./steps/BasicInfoStep";
import { AttendanceStep } from "./steps/AttendanceStep";
import { AgendaStep } from "./steps/AgendaStep";
import { ActionPlanStep } from "./steps/ActionPlanStep";
import { ClosingStep } from "./steps/ClosingStep";
import { ChevronLeft, ChevronRight, Check, Loader2, CloudOff, RefreshCw } from "lucide-react";
import { parseAsTimezone } from "@/config/timezone";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { CreateMeetingMinuteInput, MeetingMinute, MeetingStatus } from "@/types/meetings";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

const AUTO_SAVE_INTERVAL = 300000;
const LOCAL_STORAGE_KEY = "meeting-wizard-draft";

interface MeetingWizardProps {
  editData?: MeetingMinute;
  onSuccess?: () => void;
}

const STEPS = [
  { id: "basicos", label: "Datos Básicos" },
  { id: "asistencia", label: "Asistencia" },
  { id: "agenda", label: "Agenda y Discusión" },
  { id: "acciones", label: "Plan de Acción" },
  { id: "cierre", label: "Cierre" },
];

export function MeetingWizard({ editData, onSuccess }: MeetingWizardProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [currentStep, setCurrentStep] = useState(0);

  const { data: profiles = [], isLoading: profilesLoading } = useQuery({
    queryKey: ["meeting-profiles"],
    queryFn: () => meetingMinutesService.fetchProfiles(),
  });

  const { data: series = [] } = useQuery({
    queryKey: ["meeting-series"],
    queryFn: () => meetingMinutesService.fetchSeries(),
  });

  const { data: templates = [] } = useQuery({
    queryKey: ["meeting-templates"],
    queryFn: () => meetingMinutesService.fetchTemplates(),
  });

  const getDefaultValues = () => {
    if (editData) {
      return {
        title: editData.title,
        date: editData.date?.slice(0, 16) || "",
        end_time: editData.end_time?.slice(0, 16) || null,
        location: editData.location || "",
        meeting_url: editData.meeting_url || "",
        series_id: editData.series_id || null,
        template_id: editData.template_id || null,
        summary: editData.summary || "",
        decisions: editData.decisions || "",
        notes: editData.notes || "",
        next_meeting_date: editData.next_meeting_date?.slice(0, 16) || null,
        next_meeting_notes: editData.next_meeting_notes || "",
        status: editData.status || "borrador",
        meeting_type: editData.meeting_type ?? "external",
        meeting_scope:
          editData.meeting_scope ??
          (editData.meeting_type === "l10" ? "internal" : "external"),
        signed_by: editData.signed_by || null,
        attendees:
          editData.attendees?.map((a) => ({
            user_id: a.user_id || undefined,
            guest_name: a.guest_name || undefined,
            guest_email: a.guest_email || undefined,
            role: a.role || "",
            status: a.status,
          })) || [],
        agenda_items:
          editData.agenda_items?.map((a) => ({
            title: a.title,
            description: a.description || "",
            sort_order: a.sort_order,
            duration_minutes: a.duration_minutes || null,
          })) || [],
        action_items:
          editData.action_items?.map((a) => ({
            id: a.id,
            description: a.description,
            assigned_to: a.assigned_to || a.guest_assigned_to || null,
            guest_assigned_to: a.guest_assigned_to || null,
            deadline: a.deadline || null,
            priority: a.priority || "media",
          })) || [],
        send_email: false,
        send_email_to: [],
      };
    }
    return {
      title: "",
      date: "",
      end_time: null,
      location: "",
      meeting_url: "",
      series_id: null,
      template_id: null,
      summary: "",
      decisions: "",
      notes: "",
      next_meeting_date: null,
      next_meeting_notes: "",
      status: "borrador" as const,
      meeting_type: "external" as const,
      meeting_scope: "external" as const,
      signed_by: null,
      attendees: [],
      agenda_items: [],
      action_items: [],
      send_email: false,
      send_email_to: [],
    };
  };

  const form = useForm({
    resolver: zodResolver(meetingMinuteSchema),
    defaultValues: getDefaultValues(),
  });

  const [draftId, setDraftId] = useState<string | null>(editData?.id || null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<any>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setInterval>>();
  const lastSavedRef = useRef<string>("");

  const hasBasicInfo = () => {
    const v = form.getValues();
    return !!v.title && !!v.date;
  };

  const buildInput = useCallback((values: any, status: MeetingStatus): CreateMeetingMinuteInput => {
    const meetingType = values.meeting_type === "l10" ? "l10" : "external";
    return {
      title: values.title,
      date: parseAsTimezone(values.date).toISOString(),
      end_time: values.end_time ? parseAsTimezone(values.end_time).toISOString() : null,
      location: values.location || null,
      meeting_url: values.meeting_url || null,
      series_id: values.series_id || null,
      template_id: values.template_id || null,
      summary: values.summary || null,
      decisions: values.decisions || null,
      notes: values.notes || null,
      next_meeting_date: values.next_meeting_date
        ? parseAsTimezone(values.next_meeting_date).toISOString()
        : null,
      next_meeting_notes: values.next_meeting_notes || null,
      status,
      meeting_type: meetingType,
      meeting_scope: meetingType === "l10" ? "internal" : "external",
      signed_by: values.signed_by || null,
      attendees: values.attendees || [],
      agenda_items: (values.agenda_items || []).map((item: any, i: number) => ({
        ...item,
        sort_order: i,
      })),
      action_items: values.action_items || [],
    };
  }, []);

  const saveToLocalStorage = useCallback(
    (values: any) => {
      try {
        const serializable = {
          title: values.title,
          date: values.date,
          end_time: values.end_time,
          location: values.location,
          meeting_url: values.meeting_url,
          series_id: values.series_id,
          template_id: values.template_id,
          summary: values.summary,
          decisions: values.decisions,
          notes: values.notes,
          next_meeting_date: values.next_meeting_date,
          next_meeting_notes: values.next_meeting_notes,
          status: values.status,
          meeting_type: values.meeting_type,
          meeting_scope: values.meeting_scope,
          signed_by: values.signed_by,
          attendees: values.attendees,
          agenda_items: values.agenda_items,
          action_items: values.action_items,
          send_email: values.send_email,
          send_email_to: values.send_email_to,
          currentStep,
        };
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(serializable));
      } catch {
        /* localStorage may be full or unavailable */
      }
    },
    [currentStep],
  );

  const clearLocalStorage = useCallback(() => {
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      /* noop */
    }
  }, []);

  const autoSaveDraft = useCallback(async () => {
    if (editData) return;
    if (!hasBasicInfo()) return;

    const values = form.getValues();
    const valuesKey = JSON.stringify(values);
    if (valuesKey === lastSavedRef.current) return;

    setIsAutoSaving(true);
    try {
      const input = buildInput(values, "borrador");
      let id: string;
      if (draftId) {
        await meetingMinutesService.update(draftId, input);
        id = draftId;
      } else {
        id = await meetingMinutesService.create(input);
        setDraftId(id);
      }
      lastSavedRef.current = valuesKey;
      setLastSaved(new Date());
      saveToLocalStorage(values);
    } catch (err) {
      console.error("Auto-save error:", err);
    } finally {
      setIsAutoSaving(false);
    }
  }, [editData, draftId, buildInput, saveToLocalStorage]);

  useEffect(() => {
    if (editData) return;

    autoSaveTimerRef.current = setInterval(autoSaveDraft, AUTO_SAVE_INTERVAL);
    return () => clearInterval(autoSaveTimerRef.current);
  }, [editData, autoSaveDraft]);

  useEffect(() => {
    if (editData) return;

    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setPendingDraft(parsed);
        setRestoreDialogOpen(true);
      } catch {
        /* invalid JSON */
      }
    }
  }, [editData]);

  useEffect(() => {
    if (editData) return;

    const handleBeforeUnload = () => {
      const values = form.getValues();
      if (values.title || values.date) {
        saveToLocalStorage(values);
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [editData, form, saveToLocalStorage]);

  const handleRestoreDraft = () => {
    if (pendingDraft) {
      const { currentStep: savedStep, ...formValues } = pendingDraft;
      form.reset(formValues);
      if (typeof savedStep === "number" && savedStep > 0) {
        setCurrentStep(savedStep);
      }
      setLastSaved(new Date());
      toast.success("Borrador local restaurado");
    }
    setRestoreDialogOpen(false);
    setPendingDraft(null);
  };

  const handleDiscardDraft = () => {
    clearLocalStorage();
    setRestoreDialogOpen(false);
    setPendingDraft(null);
  };

  const handleCancel = () => {
    if (draftId) {
      clearLocalStorage();
      navigate("/gestion/minutas");
    } else {
      clearLocalStorage();
      navigate("/gestion/minutas");
    }
  };

  const mutation = useMutation({
    mutationFn: async (values: any) => {
      const input = buildInput(values, values.status as MeetingStatus);

      const meetingId = draftId || editData?.id;
      if (meetingId) {
        await meetingMinutesService.update(meetingId, input);
        return meetingId;
      }
      return await meetingMinutesService.create(input);
    },
    onSuccess: async (meetingId) => {
      const values = form.getValues();

      if (["publicada", "firmada"].includes(values.status)) {
        try {
          const count = await meetingMinutesService.syncActionItemsToAcuerdos(meetingId);
          if (count > 0) {
            toast.success(`${count} acuerdo(s) generado(s) desde el plan de acción`);
            queryClient.invalidateQueries({ queryKey: ["acuerdos"] });
          }
        } catch {
          toast.error("Error al sincronizar algunos action items con acuerdos");
        }
      }

      if (values.send_email && values.send_email_to?.length > 0) {
        const selectedAttendees = values.attendees.filter((a: any) => {
          const key = a.user_id || a.guest_email || `guest_${a.guest_name || ""}`;
          return values.send_email_to.includes(key);
        });
        if (selectedAttendees.length > 0) {
          try {
            await meetingMinutesService.sendEmail(meetingId, selectedAttendees);
            toast.success("Minuta creada y enviada por correo");
          } catch {
            toast.success("Minuta creada (error al enviar correo)");
          }
        } else {
          toast.success(editData ? "Minuta actualizada" : "Minuta creada");
        }
      } else {
        toast.success(editData ? "Minuta actualizada" : "Minuta creada");
      }
      clearLocalStorage();
      queryClient.invalidateQueries({ queryKey: ["meeting-minutes"] });
      if (onSuccess) {
        onSuccess();
      } else {
        navigate("/gestion/minutas");
      }
    },
    onError: (error: any) => {
      toast.error(error.message || "Error al guardar la minuta");
    },
  });

  const handleNext = async () => {
    const fieldsToValidate =
      {
        0: ["title", "date"],
        1: [],
        2: [],
        3: [],
        4: [],
      }[currentStep] || [];

    const isValid = await form.trigger(fieldsToValidate as any);
    if (isValid) {
      if (!editData) {
        await autoSaveDraft();
      }
      setCurrentStep((prev) => Math.min(prev + 1, STEPS.length - 1));
    }
  };

  const handleBack = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  };

  const handleSubmit = async () => {
    const values = form.getValues();
    const isValid = await form.trigger();
    if (isValid) {
      mutation.mutate(values);
    }
  };

  return (
    <FormProvider {...form}>
      <form onSubmit={(e) => e.preventDefault()} className={cn(GESTION_SURFACE, "mx-auto max-w-5xl")}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
              {editData ? "Editar minuta" : "Nueva minuta"}
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              {editData
                ? "Actualiza el acta y su plan de acción."
                : "Captura el acta de la reunión paso a paso."}
            </p>
          </div>
          {draftId && !editData && (
            <span className="text-[11px] text-slate-500">
              {isAutoSaving ? (
                <span className="flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin" /> Guardando...
                </span>
              ) : lastSaved ? (
                <span className="flex items-center gap-1.5">
                  <CloudOff className="h-3 w-3" /> Guardado{" "}
                  {formatDistanceToNow(lastSaved, { addSuffix: true, locale: es })}
                </span>
              ) : null}
            </span>
          )}
        </div>

        <div className={cn(GESTION_CARD, "overflow-hidden")}>
          <div className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.06] px-4 py-3">
            {STEPS.map((step, index) => (
              <div key={step.id} className="flex min-w-0 items-center">
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-medium tabular-nums transition-colors",
                      index < currentStep
                        ? "bg-indigo-500/20 text-indigo-300"
                        : index === currentStep
                          ? "bg-indigo-600 text-white"
                          : "bg-white/[0.06] text-slate-500",
                    )}
                  >
                    {index < currentStep ? <Check className="h-3.5 w-3.5" /> : index + 1}
                  </div>
                  <span
                    className={cn(
                      "hidden whitespace-nowrap text-xs md:inline",
                      index === currentStep
                        ? "font-medium text-slate-100"
                        : "text-slate-500",
                    )}
                  >
                    {step.label}
                  </span>
                </div>
                {index < STEPS.length - 1 && (
                  <div
                    className={cn(
                      "mx-2 h-px w-6 md:w-10",
                      index < currentStep ? "bg-indigo-500/50" : "bg-white/[0.08]",
                    )}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="min-h-[320px] p-4 sm:p-5">
            {currentStep === 0 && <BasicInfoStep series={series} templates={templates} />}
            {currentStep === 1 && (
              <AttendanceStep profiles={profiles} profilesLoading={profilesLoading} />
            )}
            {currentStep === 2 && <AgendaStep />}
            {currentStep === 3 && <ActionPlanStep profiles={profiles} />}
            {currentStep === 4 && <ClosingStep profiles={profiles} />}
          </div>

          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#131722]/95 px-4 py-3 backdrop-blur sm:px-5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={currentStep === 0 ? handleCancel : handleBack}
              className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
            >
              {currentStep === 0 ? (
                "Cancelar"
              ) : (
                <>
                  <ChevronLeft className="h-3.5 w-3.5" />
                  {STEPS[currentStep - 1].label}
                </>
              )}
            </Button>

            {currentStep < STEPS.length - 1 ? (
              <Button
                type="button"
                size="sm"
                onClick={handleNext}
                className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
              >
                {STEPS[currentStep + 1].label}
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={handleSubmit}
                disabled={mutation.isPending}
                className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
              >
                {mutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    {editData ? "Actualizar minuta" : "Guardar minuta"}
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </form>

      <AlertDialog open={restoreDialogOpen} onOpenChange={setRestoreDialogOpen}>
        <AlertDialogContent className="border border-white/[0.08] bg-[#131722] text-slate-100 sm:rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-100">¿Restaurar borrador?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              Hay un borrador sin finalizar guardado en este navegador. ¿Deseas continuar donde lo
              dejaste?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={handleDiscardDraft}
              className={cn(GESTION_BUTTON_OUTLINE, "sm:mt-0")}
            >
              Descartar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRestoreDraft}
              className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FormProvider>
  );
}
