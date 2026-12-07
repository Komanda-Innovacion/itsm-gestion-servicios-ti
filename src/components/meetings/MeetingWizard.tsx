import { useState, useEffect, useRef, useCallback } from "react";
import { useForm, FormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { CreateMeetingMinuteInput, MeetingMinute } from "@/types/meetings";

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

  const buildInput = useCallback((values: any, status: string): CreateMeetingMinuteInput => {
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
      const input = buildInput(values, values.status);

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
    console.log("🔍 Action items before submit:", values.action_items);
    const isValid = await form.trigger();
    if (isValid) {
      mutation.mutate(values);
    } else {
      console.log("❌ Validation failed");
    }
  };

  return (
    <FormProvider {...form}>
      <form onSubmit={(e) => e.preventDefault()}>
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              {editData ? "Editar Minuta" : "Nueva Minuta / Acta de Reunión"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Steps indicator */}
            <div className="flex items-center justify-between mb-8">
              {STEPS.map((step, index) => (
                <div key={step.id} className="flex items-center">
                  <div className="flex items-center gap-2">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium ${
                        index < currentStep
                          ? "bg-primary text-primary-foreground"
                          : index === currentStep
                            ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {index < currentStep ? <Check className="h-4 w-4" /> : index + 1}
                    </div>
                    <span
                      className={`text-sm hidden md:inline ${
                        index === currentStep
                          ? "font-medium text-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {index < STEPS.length - 1 && (
                    <div
                      className={`h-px w-8 md:w-16 mx-2 ${
                        index < currentStep ? "bg-primary" : "bg-muted"
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="min-h-[300px]">
              {currentStep === 0 && <BasicInfoStep series={series} templates={templates} />}
              {currentStep === 1 && (
                <AttendanceStep profiles={profiles} profilesLoading={profilesLoading} />
              )}
              {currentStep === 2 && <AgendaStep />}
              {currentStep === 3 && <ActionPlanStep profiles={profiles} />}
              {currentStep === 4 && <ClosingStep profiles={profiles} />}
            </div>
          </CardContent>
          <CardFooter className="flex justify-between border-t pt-6">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={currentStep === 0 ? handleCancel : handleBack}
              >
                {currentStep === 0 ? (
                  "Cancelar"
                ) : (
                  <>
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    {STEPS[currentStep - 1].label}
                  </>
                )}
              </Button>

              {draftId && !editData && currentStep > 0 && (
                <span className="text-xs text-muted-foreground hidden sm:inline">
                  {isAutoSaving ? (
                    <span className="flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" /> Guardando...
                    </span>
                  ) : lastSaved ? (
                    <span className="flex items-center gap-1">
                      <CloudOff className="h-3 w-3" /> Guardado{" "}
                      {formatDistanceToNow(lastSaved, { addSuffix: true, locale: es })}
                    </span>
                  ) : null}
                </span>
              )}
            </div>

            {currentStep < STEPS.length - 1 ? (
              <Button type="button" onClick={handleNext}>
                {STEPS[currentStep + 1].label}
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button type="button" onClick={handleSubmit} disabled={mutation.isPending}>
                {mutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 mr-1" />
                    {editData ? "Actualizar Minuta" : "Guardar Minuta"}
                  </>
                )}
              </Button>
            )}
          </CardFooter>
        </Card>
      </form>

      <AlertDialog open={restoreDialogOpen} onOpenChange={setRestoreDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Restaurar borrador?</AlertDialogTitle>
            <AlertDialogDescription>
              Se encontró un borrador sin finalizar guardado en este navegador. ¿Deseas restaurarlo
              para continuar donde lo dejaste?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleDiscardDraft}>Descartar</AlertDialogCancel>
            <AlertDialogAction onClick={handleRestoreDraft}>
              <RefreshCw className="h-4 w-4 mr-1" /> Restaurar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FormProvider>
  );
}
