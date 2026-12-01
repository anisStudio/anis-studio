import React, { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  fetchProjectById,
  fetchClientById,
  fetchCarpenterById,
  fetchProjectFilesForProject,
  updateProjectStatus,
  fetchVrScenesForProject,
  createVrScene,
  fetchVrAppointmentsForScene,
  createVrAppointment,
  deleteProject,
  updateProjectReviewRequestSentAt,
  fetchReviewRequestTemplate,
  upsertReviewRequestTemplate,
  type ReviewRequestTemplate,
  type VrScene,
  type VrSceneType,
  type VrAppointment,
  type VrAppointmentStatus,
  type VrAppointmentLocationPreference,
} from "../lib/interiors";
import { AdminInteriorsProjectImageGallery } from "../components/AdminInteriorsProjectImageGallery";
import { VrPublicLinkPanel } from "../components/VrPublicLinkPanel";
import { useSettings } from "../hooks/useSettings";

type Project = NonNullable<Awaited<ReturnType<typeof fetchProjectById>>>;
type Client = NonNullable<Awaited<ReturnType<typeof fetchClientById>>>;
type Carpenter = NonNullable<Awaited<ReturnType<typeof fetchCarpenterById>>>;
type ProjectFile = Awaited<
  ReturnType<typeof fetchProjectFilesForProject>
>[number];

const STATUS_OPTIONS: { value: Project["status"]; label: string }[] = [
  { value: "inquiry", label: "Upit" },
  { value: "3d_in_progress", label: "3D u izradi" },
  { value: "3d_done", label: "3D gotovo" },
  { value: "vr_in_progress", label: "VR u izradi" },
  { value: "vr_done", label: "VR gotovo" },
  { value: "presented", label: "Prezentirano" },
];

type NewAppointmentFormState = {
  scheduledAt: string;
  status: VrAppointmentStatus;
  locationPreference: string;
  vrLink: string;
  notes: string;
};

function getDefaultNewAppointmentForm(): NewAppointmentFormState {
  return {
    scheduledAt: "",
    status: "scheduled",
    locationPreference: "online",
    vrLink: "",
    notes: "",
  };
}

function formatLocationPreference(value: string | null): string {
  if (!value) return "—";
  switch (value) {
    case "online":
      return "Online (Meet/Zoom/Teams)";
    case "showroom":
      return "VR showroom / Ani's Studio";
    case "client_home":
      return "Na lokaciji klijenta";
    case "other":
      return "Drugo";
    default:
      return value;
  }
}

/** Iz project.notes (javna forma uvijek upisuje DA/NE). Podržan i stariji tekst s „zanima me”. */
function parsePhotorealisticFromNotes(
  notes: string | null | undefined
): boolean {
  if (!notes?.trim()) return false;
  const m = notes.match(/Fotorealistični prikaz prostora:\s*(DA|NE)\b/i);
  if (m) return m[1].toUpperCase() === "DA";
  return /Fotorealistični prikaz prostora:.*zanima me/i.test(notes);
}

const INTERIORS_REVIEW_URL =
  "https://anis-studio.vercel.app/ostavi-recenziju?category=interiors";

/** Jednostavna provjera za osobno pozdravljanje u poruci za recenziju (bez emaila / posebnih znakova). */
function extractSafeFirstNameForGreeting(
  raw: string | null | undefined
): string | null {
  if (!raw?.trim()) return null;
  const t = raw.trim();
  if (/@|[/:]/.test(t)) return null;
  const first = t.split(/\s+/)[0]?.replace(/^[^\p{L}]+/u, "") ?? "";
  if (!first || first.length > 40) return null;
  if (!/^[\p{L}'’`-]+$/u.test(first)) return null;
  const lower = first.toLocaleLowerCase("hr-HR");
  return lower.charAt(0).toLocaleUpperCase("hr-HR") + lower.slice(1);
}

function buildInteriorsReviewRequestMessage(greetingName: string | null): string {
  const greetingLine = greetingName
    ? `Pozdrav ${greetingName},`
    : "Pozdrav,";

  return `${greetingLine}

hvala vam na povjerenju i suradnji na projektu vizualizacije interijera.

Ako ste zadovoljni suradnjom, puno bi mi značilo da ostavite kratku recenziju za Ani's Studio. Recenzija se prije javne objave pregledava, a sami možete odabrati želite li da se vaše ime prikaže punim imenom, samo imenom, inicijalima ili anonimno.

Link za recenziju:
${INTERIORS_REVIEW_URL}

Hvala vam još jednom.`;
}

/** Zadana poruka za admin blok; `client` uključite za cjelovit pozdrav (profil), ili `null` pri resetu na novi projekt da se izbjegne križanje s prethodno učitanim klijentom. */
function buildDefaultInteriorsReviewMessage(
  project: Project,
  client: Client | null
): string {
  const snapshot = parseContactFromNotes(project.notes);
  const greetingName =
    project.user_type === "client"
      ? extractSafeFirstNameForGreeting(snapshot.name) ??
        extractSafeFirstNameForGreeting(client?.name ?? null)
      : null;
  return buildInteriorsReviewRequestMessage(greetingName);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }

  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Izvlači kontaktni snapshot iz project.notes koji upisuje klijentski form. */
function parseContactFromNotes(notes: string | null | undefined): {
  name: string | null;
  email: string | null;
  phone: string | null;
} {
  if (!notes?.trim()) return { name: null, email: null, phone: null };

  const extract = (label: string): string | null => {
    const m = notes.match(new RegExp("^" + label + ":\\s*(.+)$", "im"));
    if (!m) return null;
    const val = m[1].trim();
    return val === "" ? null : val;
  };

  const phone = extract("Telefon");
  return {
    name: extract("Kontakt ime"),
    email: extract("Email"),
    phone: phone === "\u2014" ? null : phone,
  };
}

const AdminInteriorsProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { settings } = useSettings();
  const vrEnabled = settings?.interiors_vr_enabled ?? false;

  const [project, setProject] = useState<Project | null>(null);
  const reviewProjectRef = useRef(project);
  useEffect(() => { reviewProjectRef.current = project; }, [project]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [client, setClient] = useState<Client | null>(null);
  const [carpenter, setCarpenter] = useState<Carpenter | null>(null);
  const [isLoadingRelated, setIsLoadingRelated] = useState(false);
  const [relatedError, setRelatedError] = useState<string | null>(null);

  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [fileTypeFilter, setFileTypeFilter] = useState<string>("all");

  const [vrScenes, setVrScenes] = useState<VrScene[]>([]);
  const [isLoadingVrScenes, setIsLoadingVrScenes] = useState(false);
  const [vrScenesError, setVrScenesError] = useState<string | null>(null);

  const [isCreatingVrScene, setIsCreatingVrScene] = useState(false);
  const [newSceneType, setNewSceneType] = useState<VrSceneType | "">("");
  const [newSceneTitle, setNewSceneTitle] = useState("");
  const [newSceneUrl, setNewSceneUrl] = useState("");

  // Archive state
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  // Restore from archive state
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  // Delete state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteStorageWarning, setDeleteStorageWarning] = useState<string[] | null>(null);

  const [reviewCopyFeedback, setReviewCopyFeedback] = useState<
    "idle" | "copied" | "error"
  >("idle");

  const [reviewMessageDraft, setReviewMessageDraft] = useState("");

  const [reviewRequestToggleSaving, setReviewRequestToggleSaving] =
    useState(false);
  const [reviewRequestSaveFeedback, setReviewRequestSaveFeedback] = useState<
    "idle" | "success" | "error"
  >("idle");
  const [reviewRequestSaveError, setReviewRequestSaveError] = useState<
    string | null
  >(null);

  const [interiorsReviewTemplate, setInteriorsReviewTemplate] =
    useState<ReviewRequestTemplate | null>(null);
  const [reviewTemplateLoading, setReviewTemplateLoading] = useState(false);
  const [reviewTemplateLoadError, setReviewTemplateLoadError] = useState<
    string | null
  >(null);
  const [isSavingReviewTemplate, setIsSavingReviewTemplate] = useState(false);
  const [reviewTemplateSaveFeedback, setReviewTemplateSaveFeedback] =
    useState<"idle" | "success" | "error">("idle");
  const [reviewTemplateSaveError, setReviewTemplateSaveError] = useState<
    string | null
  >(null);

  // State for VR appointments
  const [appointmentsByScene, setAppointmentsByScene] = useState<Record<string, VrAppointment[]>>({});
  const [appointmentsLoadingByScene, setAppointmentsLoadingByScene] = useState<Record<string, boolean>>({});
  const [appointmentsErrorByScene, setAppointmentsErrorByScene] = useState<Record<string, string | null>>({});
  const [newAppointmentByScene, setNewAppointmentByScene] = useState<Record<string, NewAppointmentFormState>>({});

  useEffect(() => {
    setReviewCopyFeedback("idle");
  }, [project?.id]);

  useEffect(() => {
    setReviewRequestSaveFeedback("idle");
    setReviewRequestSaveError(null);
  }, [project?.id]);

  useEffect(() => {
    setReviewTemplateSaveFeedback("idle");
    setReviewTemplateSaveError(null);
    setReviewTemplateLoadError(null);
    setInteriorsReviewTemplate(null);
    setReviewMessageDraft("");
  }, [id]);

  /** Učitaj globalni predložak i puni textarea (samo pri promjeni projekta / rute). */
  useEffect(() => {
    const snapshot = reviewProjectRef.current;
    if (!snapshot || !id || snapshot.id !== id) return;
    let cancelled = false;

    setReviewTemplateLoading(true);
    setReviewTemplateLoadError(null);

    (async () => {
      try {
        const t = await fetchReviewRequestTemplate("interiors");
        if (cancelled || snapshot.id !== id) return;
        setInteriorsReviewTemplate(t);
        const fromTemplate = t?.message?.trim();
        setReviewMessageDraft(
          fromTemplate
            ? t!.message
            : buildDefaultInteriorsReviewMessage(snapshot, null)
        );
      } catch (error) {
        console.error(
          "[AdminInteriorsProjectDetailPage] Failed to load review template:",
          error
        );
        if (cancelled || snapshot.id !== id) return;
        setInteriorsReviewTemplate(null);
        setReviewTemplateLoadError(
          error instanceof Error
            ? error.message
            : "Predložak se nije mogao učitati."
        );
        setReviewMessageDraft(
          buildDefaultInteriorsReviewMessage(snapshot, null)
        );
      } finally {
        if (!cancelled && snapshot.id === id) {
          setReviewTemplateLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [project?.id, id]);

  useEffect(() => {
    if (reviewCopyFeedback === "idle") return;
    const t = window.setTimeout(() => setReviewCopyFeedback("idle"), 4500);
    return () => window.clearTimeout(t);
  }, [reviewCopyFeedback]);

  useEffect(() => {
    if (reviewRequestSaveFeedback !== "success") return;
    const t = window.setTimeout(
      () => setReviewRequestSaveFeedback("idle"),
      4000
    );
    return () => window.clearTimeout(t);
  }, [reviewRequestSaveFeedback]);

  useEffect(() => {
    if (reviewTemplateSaveFeedback !== "success") return;
    const t = window.setTimeout(
      () => setReviewTemplateSaveFeedback("idle"),
      4000
    );
    return () => window.clearTimeout(t);
  }, [reviewTemplateSaveFeedback]);

  useEffect(() => {
    let isCancelled = false;

    const load = async () => {
      if (!id) {
        setLoadError("Nedostaje ID projekta u ruti.");
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setLoadError(null);

        const data = await fetchProjectById(id);

        if (!isCancelled) {
          if (!data) {
            setLoadError("Projekt nije pronađen.");
          } else {
            setProject(data);
          }
        }
      } catch (error) {
        console.error("[AdminInteriorsProjectDetailPage] Failed to load project:", error);
        if (!isCancelled) {
          setLoadError("Došlo je do greške pri dohvaćanju projekta.");
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    load();

    return () => {
      isCancelled = true;
    };
  }, [id]);

  useEffect(() => {
    let isCancelled = false;

    const loadRelated = async () => {
      // reset starog stanja
      setClient(null);
      setCarpenter(null);
      setRelatedError(null);

      if (!project) return;

      if (project.user_type === "client" && project.client_id) {
        try {
          setIsLoadingRelated(true);
          const data = await fetchClientById(project.client_id);

          if (!isCancelled) {
            if (!data) {
              setRelatedError("Klijent nije pronađen.");
            } else {
              setClient(data);
            }
          }
        } catch (error) {
          console.error(
            "[AdminInteriorsProjectDetailPage] Failed to load client:",
            error
          );
          if (!isCancelled) {
            setRelatedError("Došlo je do greške pri dohvaćanju klijenta.");
          }
        } finally {
          if (!isCancelled) {
            setIsLoadingRelated(false);
          }
        }
      } else if (project.user_type === "carpenter" && project.carpenter_id) {
        try {
          setIsLoadingRelated(true);
          const data = await fetchCarpenterById(project.carpenter_id);

          if (!isCancelled) {
            if (!data) {
              setRelatedError("Stolar / studio nije pronađen.");
            } else {
              setCarpenter(data);
            }
          }
        } catch (error) {
          console.error(
            "[AdminInteriorsProjectDetailPage] Failed to load carpenter:",
            error
          );
          if (!isCancelled) {
            setRelatedError("Došlo je do greške pri dohvaćanju stolara / studija.");
          }
        } finally {
          if (!isCancelled) {
            setIsLoadingRelated(false);
          }
        }
      }
    };

    loadRelated();

    return () => {
      isCancelled = true;
    };
  }, [project]);

  useEffect(() => {
    let isCancelled = false;

    const loadFiles = async () => {
      setFiles([]);
      setFilesError(null);

      if (!project) return;

      try {
        setIsLoadingFiles(true);
        const data = await fetchProjectFilesForProject(project.id);

        if (!isCancelled) {
          setFiles(data);
        }
      } catch (error) {
        console.error(
          "[AdminInteriorsProjectDetailPage] Failed to load project files:",
          error
        );
        if (!isCancelled) {
          setFilesError("Došlo je do greške pri dohvaćanju datoteka projekta.");
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingFiles(false);
        }
      }
    };

    loadFiles();

    return () => {
      isCancelled = true;
    };
  }, [project]);

  useEffect(() => {
    let isCancelled = false;

    const loadVrScenes = async () => {
      setVrScenes([]);
      setVrScenesError(null);

      if (!project || !project.id) return;

      try {
        setIsLoadingVrScenes(true);
        const data = await fetchVrScenesForProject(project.id);

        if (!isCancelled) {
          setVrScenes(data);
        }
      } catch (error) {
        console.error(
          "[AdminInteriorsProjectDetailPage] Failed to load VR scenes:",
          error
        );
        if (!isCancelled) {
          setVrScenesError("Došlo je do greške pri dohvaćanju VR scena.");
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingVrScenes(false);
        }
      }
    };

    loadVrScenes();

    return () => {
      isCancelled = true;
    };
  }, [project]);

  // Automatski učitaj termine za sve VR scene
  useEffect(() => {
    if (!vrScenes || vrScenes.length === 0) return;

    vrScenes.forEach((scene) => {
      // Ako želiš izbjeći dupli fetch kad je već ručno osvježeno:
      if (!appointmentsByScene[scene.id]) {
        loadAppointmentsForScene(scene.id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vrScenes]);

  const handleBack = () => {
    navigate("/admin/interiors-projects");
  };

  const handlePrint = () => {
    window.print();
  };

  const handleStatusChange = async (newStatus: Project["status"]) => {
    if (!project || newStatus === project.status) return;

    const previousStatus = project.status;
    setProject({ ...project, status: newStatus });
    setIsUpdatingStatus(true);

    try {
      await updateProjectStatus(project.id, newStatus);
    } catch (error) {
      console.error(
        "[AdminInteriorsProjectDetail] Failed to update status:",
        error
      );
      setProject({ ...project, status: previousStatus });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleReviewRequestSentToggle = async () => {
    if (!project) return;

    const isSent = project.review_request_sent_at != null;
    const nextSent = !isSent;

    setReviewRequestToggleSaving(true);
    setReviewRequestSaveFeedback("idle");
    setReviewRequestSaveError(null);

    try {
      const updated = await updateProjectReviewRequestSentAt(
        project.id,
        nextSent ? new Date().toISOString() : null
      );
      setProject(updated);
      setReviewRequestSaveFeedback("success");
    } catch (error) {
      console.error(
        "[AdminInteriorsProjectDetailPage] Failed to update review request flag:",
        error
      );
      setReviewRequestSaveFeedback("error");
      setReviewRequestSaveError(
        error instanceof Error
          ? error.message
          : "Spremanje statusa nije uspjelo."
      );
    } finally {
      setReviewRequestToggleSaving(false);
    }
  };

  const handleSaveReviewTemplate = async () => {
    if (reviewRequestSent || !reviewMessageDraft.trim()) return;

    setIsSavingReviewTemplate(true);
    setReviewTemplateSaveFeedback("idle");
    setReviewTemplateSaveError(null);

    try {
      const row = await upsertReviewRequestTemplate(
        "interiors",
        reviewMessageDraft
      );
      setInteriorsReviewTemplate(row);
      setReviewTemplateSaveFeedback("success");
    } catch (error) {
      console.error(
        "[AdminInteriorsProjectDetailPage] Failed to save review template:",
        error
      );
      setReviewTemplateSaveFeedback("error");
      setReviewTemplateSaveError(
        error instanceof Error
          ? error.message
          : "Spremanje predloška nije uspjelo."
      );
    } finally {
      setIsSavingReviewTemplate(false);
    }
  };

  const handleCreateVrScene = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!project || !newSceneType || !newSceneTitle.trim() || !newSceneUrl.trim()) {
      return;
    }

    setIsCreatingVrScene(true);

    try {
      const input: Parameters<typeof createVrScene>[0] = {
        project_id: project.id,
        scene_type: newSceneType as VrSceneType,
        title: newSceneTitle.trim(),
      };

      // Odaberi koje URL polje popuniti na temelju scene_type
      if (newSceneType === "simlab_package") {
        input.simlab_project_url = newSceneUrl.trim() || null;
      } else if (newSceneType === "webxr_scene") {
        input.webxr_url = newSceneUrl.trim() || null;
      } else if (newSceneType === "video_tour") {
        input.video_url = newSceneUrl.trim() || null;
      } else {
        // Za ostale tipove, koristimo webxr_url kao default
        input.webxr_url = newSceneUrl.trim() || null;
      }

      const newScene = await createVrScene(input);

      // Optimistički update: dodaj novu scenu u listu
      setVrScenes([...vrScenes, newScene]);

      // Resetiraj formu
      setNewSceneType("");
      setNewSceneTitle("");
      setNewSceneUrl("");
    } catch (error) {
      console.error(
        "[AdminInteriorsProjectDetailPage] Failed to create VR scene:",
        error
      );
      // Refetch da osvježimo listu
      try {
        const data = await fetchVrScenesForProject(project.id);
        setVrScenes(data);
      } catch (refetchError) {
        console.error(
          "[AdminInteriorsProjectDetailPage] Failed to refetch VR scenes:",
          refetchError
        );
      }
    } finally {
      setIsCreatingVrScene(false);
    }
  };

  // Helper function to load appointments for a scene
  const loadAppointmentsForScene = async (vrSceneId: string) => {
    setAppointmentsLoadingByScene((prev) => ({ ...prev, [vrSceneId]: true }));
    setAppointmentsErrorByScene((prev) => ({ ...prev, [vrSceneId]: null }));

    try {
      const data = await fetchVrAppointmentsForScene(vrSceneId);
      setAppointmentsByScene((prev) => ({ ...prev, [vrSceneId]: data }));
    } catch (error) {
      console.error(
        "[AdminInteriorsProjectDetailPage] Failed to load appointments:",
        error
      );
      setAppointmentsErrorByScene((prev) => ({
        ...prev,
        [vrSceneId]: "Došlo je do greške pri dohvaćanju termina.",
      }));
    } finally {
      setAppointmentsLoadingByScene((prev) => ({ ...prev, [vrSceneId]: false }));
    }
  };

  // Helper function to update new appointment form
  const updateNewAppointmentForm = (
    vrSceneId: string,
    patch: Partial<NewAppointmentFormState>
  ) => {
    setNewAppointmentByScene((prev) => ({
      ...prev,
      [vrSceneId]: {
        ...getDefaultNewAppointmentForm(),
        ...prev[vrSceneId],
        ...patch,
      },
    }));
  };

  // Helper function to create a new appointment
  const handleCreateAppointment = async (
    vrSceneId: string,
    e: React.FormEvent
  ) => {
    e.preventDefault();

    const formData = newAppointmentByScene[vrSceneId];
    if (!formData || !formData.scheduledAt || !formData.status) {
      return;
    }

    try {
      const input = {
        vr_scene_id: vrSceneId,
        scheduled_at: formData.scheduledAt,
        status: formData.status,
        location_preference: (formData.locationPreference || null) as VrAppointmentLocationPreference | null,
        vr_link: formData.vrLink?.trim() || null,
        notes: formData.notes?.trim() || null,
      };

      const newAppointment = await createVrAppointment(input);

      // Add new appointment to the list
      setAppointmentsByScene((prev) => ({
        ...prev,
        [vrSceneId]: [...(prev[vrSceneId] || []), newAppointment],
      }));

      // Reset form
      setNewAppointmentByScene((prev) => ({
        ...prev,
        [vrSceneId]: getDefaultNewAppointmentForm(),
      }));

      // Clear any previous errors
      setAppointmentsErrorByScene((prev) => ({
        ...prev,
        [vrSceneId]: null,
      }));
    } catch (error) {
      console.error(
        "[AdminInteriorsProjectDetailPage] Failed to create appointment:",
        error
      );
      setAppointmentsErrorByScene((prev) => ({
        ...prev,
        [vrSceneId]: "Došlo je do greške pri dodavanju termina.",
      }));
    }
  };

  const getMainUrl = (scene: VrScene): string => {
    if (scene.webxr_url) return scene.webxr_url;
    if (scene.simlab_project_url) return scene.simlab_project_url;
    if (scene.video_url) return scene.video_url;
    return "Nema URL-a";
  };

  const handleArchiveProject = async () => {
    if (!project) return;

    setIsArchiving(true);
    setArchiveError(null);

    try {
      await updateProjectStatus(project.id, "archived");
      navigate("/admin/interiors-projects");
    } catch (err) {
      console.error("[AdminInteriorsProjectDetailPage] handleArchiveProject error:", err);
      setArchiveError(
        err instanceof Error
          ? err.message
          : "Došlo je do greške pri arhiviranju projekta."
      );
      setIsArchiving(false);
    }
  };

  const handleRestoreProject = async () => {
    if (!project) return;

    setIsRestoring(true);
    setRestoreError(null);

    try {
      // Restore sets status back to "inquiry" — previous status is not stored yet
      await updateProjectStatus(project.id, "inquiry");
      setProject({ ...project, status: "inquiry" });
      setShowRestoreConfirm(false);
    } catch (err) {
      console.error("[AdminInteriorsProjectDetailPage] handleRestoreProject error:", err);
      setRestoreError(
        err instanceof Error
          ? err.message
          : "Došlo je do greške pri vraćanju projekta iz arhive."
      );
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;

    setIsDeleting(true);
    setDeleteError(null);
    setDeleteStorageWarning(null);

    try {
      const { storageErrors } = await deleteProject(project.id);

      if (storageErrors.length > 0) {
        setDeleteStorageWarning(storageErrors);
      }

      // Navigate back after a short delay so the warning is visible if needed
      setTimeout(() => {
        navigate("/admin/interiors-projects");
      }, storageErrors.length > 0 ? 3000 : 500);
    } catch (err) {
      console.error("[AdminInteriorsProjectDetailPage] handleDeleteProject error:", err);
      setDeleteError(
        err instanceof Error
          ? err.message
          : "Došlo je do greške pri brisanju projekta."
      );
      setIsDeleting(false);
    }
  };

  const reviewRequestSent = project?.review_request_sent_at != null;

  return (
    <>
      <style>{`
        @media print {
          .admin-interiors-no-print {
            display: none !important;
          }
          .admin-interiors-print-root {
            background: #fff !important;
            padding: 0 !important;
            min-height: auto !important;
          }
          .admin-interiors-print-root * {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>
    <div className="admin-interiors-print-root min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Detalji projekta
            </h1>
            <p className="text-sm text-slate-600">
              Pregled svih informacija za odabrani interijerski projekt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 admin-interiors-no-print">
            {project && project.status === "archived" && (
              <>
                <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
                  Arhivirano
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRestoreError(null);
                    setShowRestoreConfirm(true);
                  }}
                  disabled={isRestoring}
                  className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Vrati iz arhive
                </button>
              </>
            )}
            {project && project.status !== "archived" && (
              <button
                type="button"
                onClick={() => {
                  setArchiveError(null);
                  setShowArchiveConfirm(true);
                }}
                disabled={isArchiving}
                className="inline-flex items-center rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-700 shadow-sm hover:bg-amber-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Arhiviraj
              </button>
            )}
          <button
            type="button"
              onClick={handlePrint}
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            >
              Ispis
            </button>
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            ← Povratak na listu
          </button>
          </div>
        </header>

        {/* Archive inline confirmation */}
        {showArchiveConfirm && !isArchiving && (
          <div className="admin-interiors-no-print rounded-md border border-amber-300 bg-amber-50 px-4 py-3 space-y-3">
            <p className="text-xs text-slate-800">
              Arhivirati ovaj projekt? Projekt neće biti obrisan i datoteke ostaju spremljene.
            </p>
            {archiveError && (
              <p className="text-xs text-red-700 font-medium">{archiveError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleArchiveProject}
                className="inline-flex items-center rounded-md border border-amber-400 bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-amber-700"
              >
                Da, arhiviraj
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowArchiveConfirm(false);
                  setArchiveError(null);
                }}
                className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              >
                Odustani
              </button>
            </div>
          </div>
        )}

        {isArchiving && (
          <div className="admin-interiors-no-print rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
            Arhiviranje projekta...
          </div>
        )}

        {/* Restore from archive inline confirmation */}
        {showRestoreConfirm && !isRestoring && (
          <div className="admin-interiors-no-print rounded-md border border-slate-300 bg-slate-50 px-4 py-3 space-y-3">
            <p className="text-xs text-slate-800">
              Vratiti projekt iz arhive? Status će biti postavljen na Upit.
            </p>
            {restoreError && (
              <p className="text-xs text-red-700 font-medium">{restoreError}</p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRestoreProject}
                className="inline-flex items-center rounded-md border border-slate-400 bg-slate-700 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-slate-800"
              >
                Da, vrati iz arhive
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRestoreConfirm(false);
                  setRestoreError(null);
                }}
                className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              >
                Odustani
              </button>
            </div>
          </div>
        )}

        {isRestoring && (
          <div className="admin-interiors-no-print rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            Vraćanje projekta iz arhive...
          </div>
        )}

        {/* Status poruke */}
        {isLoading && (
          <div className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 flex items-center gap-2">
            <svg
              className="h-4 w-4 animate-spin text-violet-500 shrink-0"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            <span>Učitavam projekt...</span>
          </div>
        )}

        {loadError && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {loadError}
          </div>
        )}

        {!isLoading && !loadError && project && (
          <div className="space-y-6">
            {/* Klijent ili stolar */}
            {project.user_type === "client" && (
              <section className="rounded-lg border border-slate-200 bg-white p-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Klijent
                </h2>

                {isLoadingRelated && (
                  <p className="mt-3 text-xs text-slate-600">
                    Učitavam podatke o klijentu...
                  </p>
                )}

                {relatedError && (
                  <p className="mt-3 text-xs text-red-700">
                    {relatedError}
                  </p>
                )}

                {!isLoadingRelated && !relatedError && (() => {
                  const snapshot = parseContactFromNotes(project.notes);
                  const hasSnapshot = !!(snapshot.name || snapshot.email);

                  return (
                    <>
                      {hasSnapshot && (
                        <div className="mt-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-2">
                            Podaci iz ovog upita
                          </p>
                          <div className="grid gap-3 text-sm sm:grid-cols-2">
                            <InfoRow label="Ime" value={snapshot.name || "—"} />
                            <InfoRow label="Email" value={snapshot.email || "—"} />
                            <InfoRow label="Telefon" value={snapshot.phone || "—"} />
                          </div>
                        </div>
                      )}

                      {client && (
                        <div className={hasSnapshot ? "mt-4 pt-3 border-t border-slate-100" : "mt-3"}>
                          {hasSnapshot && (
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
                              Profil klijenta (može biti iz ranijih upita)
                            </p>
                          )}
                          <div className="grid gap-3 text-sm sm:grid-cols-2">
                            <InfoRow label="Ime" value={client.name || "—"} />
                            <InfoRow label="Email" value={client.email || "—"} />
                            <InfoRow label="Telefon" value={client.phone || "—"} />
                            <InfoRow label="Jezik" value={client.language || "—"} />
                          </div>
                        </div>
                      )}

                      {!hasSnapshot && !client && (
                        <p className="mt-3 text-xs text-slate-500">Nema podataka o klijentu.</p>
                      )}
                    </>
                  );
                })()}
              </section>
            )}

            {project.user_type === "carpenter" && (
              <section className="rounded-lg border border-slate-200 bg-white p-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Stolar / studio
                </h2>

                {isLoadingRelated && (
                  <p className="mt-3 text-xs text-slate-600">
                    Učitavam podatke o stolaru / studiju...
                  </p>
                )}

                {relatedError && (
                  <p className="mt-3 text-xs text-red-700">
                    {relatedError}
                  </p>
                )}

                {!isLoadingRelated && !relatedError && carpenter && (
                  <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    <InfoRow
                      label="Naziv firme"
                      value={carpenter.company_name || "—"}
                    />
                    <InfoRow
                      label="Kontakt osoba"
                      value={carpenter.contact_name || "—"}
                    />
                    <InfoRow
                      label="Email"
                      value={carpenter.email || "—"}
                    />
                    <InfoRow
                      label="Telefon"
                      value={carpenter.phone || "—"}
                    />
                  </div>
                )}
              </section>
            )}

            <section className="rounded-lg border border-slate-200 bg-white p-4 print:break-inside-avoid">
              <h2 className="text-sm font-semibold text-slate-900">
                Napomene za ovaj upit
              </h2>
              <p className="text-[11px] text-slate-500 mt-1">
                Tekst poslan uz ovaj konkretan upit — primarni sadržaj za pregled ispisa.
              </p>
              <div className="mt-3 text-sm text-slate-800 whitespace-pre-line">
                {project.notes?.trim()
                  ? project.notes
                  : "Nema napomena uz ovaj upit."}
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-4 print:break-inside-avoid">
              <h2 className="text-sm font-semibold text-slate-900">
                Fotorealistični prikaz
              </h2>
              <p className="mt-2 text-sm text-slate-800">
                {parsePhotorealisticFromNotes(project.notes) ? (
                  <span>Zatražen: Da</span>
                ) : (
                  <span>Zatražen: Ne</span>
                )}
              </p>
            </section>

            {project.user_type === "carpenter" &&
              !isLoadingRelated &&
              !relatedError &&
              carpenter?.notes?.trim() && (
                <section className="rounded-lg border border-dashed border-amber-200 bg-amber-50/70 p-4 print:break-inside-avoid">
                  <h2 className="text-xs font-semibold text-amber-950">
                    Profil suradnika (može uključivati ranije zapise)
                  </h2>
                  <p className="text-[11px] text-amber-900/85 mt-1 mb-2">
                    Tekst s profila stolara u bazi; ne mora se odnositi isključivo na ovaj upit.
                  </p>
                  <div className="text-xs text-slate-800 whitespace-pre-line">
                    {carpenter.notes}
                  </div>
                </section>
              )}
            <section className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Osnovne informacije
              </h2>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <InfoRow
                  label="Naslov"
                  value={project.title || "Bez naslova"}
                />
                <InfoRow
                  label="Tip korisnika"
                  value={project.user_type === "client" ? "Klijent" : "Stolar"}
                />
                <InfoRow
                  label="Status"
                  value={
                    project.status === "archived" ? (
                      <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
                        Arhivirano
                      </span>
                    ) : (
                      <>
                        <span className="admin-interiors-no-print inline-block">
                          <select
                            value={project.status}
                            onChange={(e) =>
                              handleStatusChange(
                                e.target.value as Project["status"]
                              )
                            }
                            disabled={isUpdatingStatus}
                            title={isUpdatingStatus ? "Spremam..." : undefined}
                            className={`rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-700 ${
                              isUpdatingStatus
                                ? "opacity-50 cursor-not-allowed"
                                : "cursor-pointer"
                            }`}
                          >
                            {STATUS_OPTIONS.filter(
                              (opt) =>
                                vrEnabled ||
                                (opt.value !== "vr_in_progress" && opt.value !== "vr_done")
                            ).map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </span>
                        <span className="hidden print:inline text-sm text-slate-900">
                          {STATUS_OPTIONS.find((o) => o.value === project.status)
                            ?.label ?? project.status}
                        </span>
                      </>
                    )
                  }
                />
                <InfoRow
                  label="VR"
                  value={project.wants_vr ? "Da" : "Ne"}
                />
                <InfoRow
                  label="Datum kreiranja"
                  value={
                    project.created_at
                      ? new Date(project.created_at).toLocaleString("hr-HR")
                      : "—"
                  }
                />
                <InfoRow
                  label="Zadnje ažuriranje"
                  value={
                    project.updated_at
                      ? new Date(project.updated_at).toLocaleString("hr-HR")
                      : "—"
                  }
                />
              </div>
            </section>

            <section className="rounded-lg border border-slate-200 bg-white p-4 print:break-inside-avoid">
              <h2 className="text-sm font-semibold text-slate-900">
                Recenzija nakon završetka projekta
              </h2>
              <div className="admin-interiors-no-print mt-3 flex flex-col gap-2 rounded-lg border border-slate-100 bg-slate-50/90 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    Molba za recenziju
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">
                      {reviewRequestSent ? "Poslano" : "Nije poslano"}
                    </span>
                    {reviewRequestSent && project.review_request_sent_at && (
                      <>
                        {" "}
                        <span className="text-slate-500">
                          · Označeno kao poslano:{" "}
                          {new Date(
                            project.review_request_sent_at
                          ).toLocaleString("hr-HR")}
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReviewRequestSentToggle}
                  disabled={reviewRequestToggleSaving}
                  className={`
                    relative inline-flex h-6 w-11 flex-shrink-0 rounded-full border-2 border-transparent
                    transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2
                    ${reviewRequestSent ? "bg-violet-600" : "bg-slate-200"}
                    ${reviewRequestToggleSaving ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
                  `.trim()}
                  role="switch"
                  aria-checked={reviewRequestSent}
                  aria-label="Molba za recenziju poslana"
                >
                  <span
                    className={`
                      pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0
                      transition duration-200 ease-in-out
                      ${reviewRequestSent ? "translate-x-5" : "translate-x-0"}
                    `.trim()}
                  />
                </button>
              </div>
              {reviewRequestSaveFeedback === "success" && (
                <p className="admin-interiors-no-print mt-2 text-xs font-medium text-emerald-700">
                  Status je spremljen.
                </p>
              )}
              {reviewRequestSaveFeedback === "error" && reviewRequestSaveError && (
                <p className="admin-interiors-no-print mt-2 text-xs font-medium text-red-700">
                  {reviewRequestSaveError}
                </p>
              )}
              <p className="mt-3 text-xs text-slate-600">
                Kopirajte kratku poruku koju možete poslati klijentu nakon završetka projekta.
              </p>
              <p
                className={`mt-2 text-xs ${
                  reviewRequestSent ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {reviewRequestSent
                  ? "Poruka je zaključana jer je molba označena kao poslana. Isključite gornji prekidač ako trebate ponovno uređivati."
                  : "Poruku možete urediti prije kopiranja."}
              </p>
              {reviewTemplateLoading && (
                <p className="mt-2 text-xs text-slate-500">Učitavam predložak poruke…</p>
              )}
              {reviewTemplateLoadError && (
                <p className="admin-interiors-no-print mt-2 text-xs font-medium text-amber-800">
                  Nije učitan globalni predložak ({reviewTemplateLoadError}).
                  Prikazana je zadana poruka za ovaj upit.
                </p>
              )}
              {!reviewTemplateLoading &&
                interiorsReviewTemplate?.message?.trim() &&
                !reviewRequestSent && (
                  <p className="mt-2 text-xs text-slate-500">
                    Tekst je učitan iz trajnog predloška za Interijeri.
                  </p>
                )}
              <div
                className={`mt-2 rounded-md transition-colors ${
                  reviewRequestSent
                    ? "border border-slate-200 bg-slate-100/80 p-2 opacity-75"
                    : ""
                }`}
              >
                <label htmlFor="review-message-draft" className="sr-only">
                  Poruka za recenziju
                </label>
                <textarea
                  id="review-message-draft"
                  value={reviewMessageDraft}
                  onChange={(e) => setReviewMessageDraft(e.target.value)}
                  rows={10}
                  spellCheck
                  disabled={reviewRequestSent || reviewTemplateLoading}
                  className={`w-full rounded-md border px-3 py-2 text-sm font-mono leading-relaxed shadow-sm resize-y min-h-[11rem] max-h-[24rem] ${
                    reviewRequestSent || reviewTemplateLoading
                      ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600"
                      : "border-slate-300 bg-white text-slate-800 focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                  }`}
                />
                <div className="admin-interiors-no-print mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={reviewRequestSent || reviewTemplateLoading}
                    onClick={async () => {
                      const ok = await copyTextToClipboard(reviewMessageDraft);
                      setReviewCopyFeedback(ok ? "copied" : "error");
                    }}
                    className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium shadow-sm ${
                      reviewRequestSent || reviewTemplateLoading
                        ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Kopiraj poruku za recenziju
                  </button>
                  <button
                    type="button"
                    disabled={reviewRequestSent || reviewTemplateLoading}
                    onClick={() => {
                      setReviewMessageDraft(buildInteriorsReviewRequestMessage(null));
                    }}
                    className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium shadow-sm ${
                      reviewRequestSent || reviewTemplateLoading
                        ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    Vrati zadanu poruku
                  </button>
                  <button
                    type="button"
                    disabled={
                      reviewRequestSent ||
                      reviewTemplateLoading ||
                      isSavingReviewTemplate ||
                      !reviewMessageDraft.trim()
                    }
                    onClick={handleSaveReviewTemplate}
                    className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium shadow-sm ${
                      reviewRequestSent ||
                      reviewTemplateLoading ||
                      isSavingReviewTemplate ||
                      !reviewMessageDraft.trim()
                        ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
                        : "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                    }`}
                  >
                    {isSavingReviewTemplate
                      ? "Spremanje…"
                      : "Spremi kao trajni predložak"}
                  </button>
                  <button
                    type="button"
                    disabled={reviewRequestSent || reviewTemplateLoading}
                    onClick={() =>
                      window.open(
                        INTERIORS_REVIEW_URL,
                        "_blank",
                        "noopener,noreferrer"
                      )
                    }
                    className={`inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium shadow-sm ${
                      reviewRequestSent || reviewTemplateLoading
                        ? "cursor-not-allowed border-slate-200 bg-violet-100/60 text-violet-400"
                        : "border-violet-200 bg-violet-50 text-violet-900 hover:bg-violet-100"
                    }`}
                  >
                    Otvori link za recenziju
                  </button>
                </div>
                <p
                  className={`admin-interiors-no-print mt-2 text-xs ${
                    reviewRequestSent ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  Spremanjem predloška mijenjate zadanu poruku za buduće Interijeri
                  molbe za recenziju.
                </p>
                {reviewTemplateSaveFeedback === "success" && (
                  <p className="admin-interiors-no-print mt-1 text-xs font-medium text-emerald-700">
                    Predložak poruke je spremljen.
                  </p>
                )}
                {reviewTemplateSaveFeedback === "error" &&
                  reviewTemplateSaveError && (
                    <p className="admin-interiors-no-print mt-1 text-xs font-medium text-red-700">
                      {reviewTemplateSaveError}
                    </p>
                  )}
              </div>
              {reviewCopyFeedback === "copied" && (
                <p className="mt-2 text-xs font-medium text-emerald-700">
                  Poruka je kopirana.
                </p>
              )}
              {reviewCopyFeedback === "error" && (
                <p className="mt-2 text-xs font-medium text-amber-800">
                  Kopiranje nije uspjelo u ovom pregledniku. Poruku možete ručno kopirati iz ispisa ili otvoriti link za recenziju.
                </p>
              )}
            </section>

            {/* Prostor i budžet */}
            <section className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Prostor i budžet
              </h2>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <InfoRow
                  label="Vrsta prostora"
                  value={project.space_type || "—"}
                />
                <InfoRow
                  label="Površina"
                  value={
                    project.area_m2 != null ? `${project.area_m2} m²` : "—"
                  }
                />
                <InfoRow
                  label="Budžet"
                  value={
                    project.budget != null ? `${project.budget} €` : "—"
                  }
                />
              </div>
            </section>

            {/* VR detalji */}
            {(project.wants_vr || vrEnabled) ? (
              <section className="rounded-lg border border-slate-200 bg-white p-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  VR detalji
                </h2>
                <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                  <InfoRow
                    label="Želi VR"
                    value={project.wants_vr ? "Da" : "Ne"}
                  />
                  <InfoRow
                    label="VR lokacija"
                    value={
                      project.vr_location_preference
                        ? mapVrLocation(project.vr_location_preference)
                        : "—"
                    }
                  />
                  <InfoRow
                    label="VR paket"
                    value={
                      project.vr_package_preference
                        ? mapVrPackage(project.vr_package_preference)
                        : "—"
                    }
                  />
                </div>
              </section>
            ) : (
              <section className="rounded-lg border border-slate-100 bg-slate-50 p-4">
                <p className="text-xs text-slate-500">
                  VR: Ne — VR opcija trenutno isključena u postavkama.
                </p>
              </section>
            )}

            {/* Datoteke projekta */}
            <section className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Datoteke projekta
              </h2>
              <p className="text-xs text-slate-500 mt-1 mb-3">
                Sve datoteke povezane s ovim projektom (tlocrti, inspiracije, fotografije, 3D eksporti).
              </p>

              {isLoadingFiles && (
                <p className="mt-3 text-xs text-slate-600">
                  Učitavam datoteke...
                </p>
              )}

              {filesError && (
                <p className="mt-3 text-xs text-red-700">{filesError}</p>
              )}

              {!isLoadingFiles && !filesError && files.length > 0 && (
                <div className="mt-3 flex items-center gap-2 admin-interiors-no-print">
                  <label className="text-xs text-gray-500">
                    Filter po tipu:
                  </label>
                  <select
                    value={fileTypeFilter}
                    onChange={(e) => setFileTypeFilter(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                  >
                    <option value="all">Sve datoteke</option>
                    <option value="plan">Tlocrt</option>
                    <option value="inspiration">Inspiracija</option>
                    <option value="space_photo">Fotografije prostora</option>
                    <option value="kitchen_sketch">Skice kuhinje</option>
                    <option value="carpenter_3d_export">3D export stolara</option>
                    <option value="vr_asset">VR asset</option>
                    <option value="other">Ostalo</option>
                  </select>
                </div>
              )}

              {!isLoadingFiles && !filesError && files.length === 0 && (
                <p className="mt-3 text-xs text-slate-600">
                  Još nema povezanih datoteka za ovaj projekt.
                </p>
              )}

              {!isLoadingFiles && !filesError && files.length > 0 && (() => {
                const filteredProjectFiles =
                  fileTypeFilter === "all"
                    ? files
                    : fileTypeFilter === "other"
                    ? files.filter(
                        (file) =>
                          ![
                            "plan",
                            "inspiration",
                            "space_photo",
                            "kitchen_sketch",
                            "carpenter_3d_export",
                            "vr_asset",
                          ].includes(file.file_type)
                      )
                    : files.filter((file) => file.file_type === fileTypeFilter);

                if (filteredProjectFiles.length === 0) {
                  return (
                    <p className="mt-3 text-xs text-slate-600">
                      Nema datoteka za odabrani filter.
                    </p>
                  );
                }

                return (
                  <>
                    <ul className="mt-3 space-y-2 text-xs text-slate-700">
                      {filteredProjectFiles.map((file) => (
                        <li
                          key={file.id}
                          className="flex flex-col gap-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                              <span className="font-medium">
                                {file.original_name}
                              </span>
                              <span className="inline-flex items-center rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-slate-700">
                                {mapFileTypeLabel(file.file_type)}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {file.size_bytes != null
                                ? `${(file.size_bytes / (1024 * 1024)).toFixed(
                                    2
                                  )} MB`
                                : ""}
                            </span>
                            {file.notes && (
                              <span className="mt-1 text-[11px] text-slate-600">
                                {file.notes}
                              </span>
                            )}
                          </div>

                          <div className="mt-1 text-[11px] text-slate-500 sm:mt-0 sm:text-right">
                            {file.created_at
                              ? new Date(file.created_at).toLocaleString(
                                  "hr-HR"
                                )
                              : ""}
                          </div>
                        </li>
                      ))}
                    </ul>
                    <AdminInteriorsProjectImageGallery
                      files={filteredProjectFiles}
                    />
                  </>
                );
              })()}
            </section>

            {project.wants_vr && (
              <VrPublicLinkPanel
                key={project.id}
                projectId={project.id}
                expiresAt={project.vr_public_link_expires_at ?? null}
                onRenewed={(expiresAt) => setProject(current => current?.id === project.id ? { ...current, vr_public_link_expires_at: expiresAt } : current)}
              />
            )}

            {/* VR scene */}
            {!(project.wants_vr || vrEnabled) && (
              <section className="rounded-lg border border-slate-100 bg-slate-50 p-4 admin-interiors-no-print">
                <p className="text-xs text-slate-500">
                  VR scene nisu dostupne dok je VR opcija isključena u postavkama.
                </p>
              </section>
            )}
            {(project.wants_vr || vrEnabled) && (
            <section className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-slate-900">
                VR scene
              </h2>
              <p className="text-xs text-slate-500 mt-1 mb-3">
                Upravljajte VR scenama i terminima za ovaj projekt.
              </p>

              {isLoadingVrScenes && (
                <p className="mt-3 text-xs text-slate-600">
                  Učitavanje VR scena...
                </p>
              )}

              {vrScenesError && (
                <p className="mt-3 text-xs text-red-700">{vrScenesError}</p>
              )}

              {!isLoadingVrScenes && !vrScenesError && vrScenes.length === 0 && (
                <p className="mt-3 text-xs text-slate-600">
                  Još nema dodanih VR scena za ovaj projekt.
                </p>
              )}

              {!isLoadingVrScenes && !vrScenesError && vrScenes.length > 0 && (
                <ul className="mt-3 space-y-4 text-xs text-slate-700">
                  {vrScenes.map((scene) => (
                    <li
                      key={scene.id}
                      className="rounded-md border border-slate-200 bg-slate-50 p-3"
                    >
                      {/* Scene info */}
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-col">
                          <span className="font-medium">{scene.title}</span>
                          <span className="text-[11px] text-slate-500">
                            {mapVrSceneType(scene.scene_type)}
                          </span>
                          <span className="mt-1 text-[11px] text-slate-600 break-all">
                            {getMainUrl(scene)}
                          </span>
                        </div>

                        <div className="mt-1 text-[11px] text-slate-500 sm:mt-0 sm:text-right">
                          {scene.created_at
                            ? new Date(scene.created_at).toLocaleString("hr-HR")
                            : ""}
                        </div>
                      </div>

                      {/* VR termini sub-section */}
                      <div className="mt-4 border-t border-slate-200 pt-3">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="text-xs font-semibold text-slate-900">
                            VR termini
                          </h3>
                          <p className="text-[10px] text-slate-500 hidden sm:block">
                            Zakazani termini za VR prezentaciju
                          </p>
                          <button
                            type="button"
                            onClick={() => loadAppointmentsForScene(scene.id)}
                            disabled={appointmentsLoadingByScene[scene.id]}
                            className="admin-interiors-no-print inline-flex items-center rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Osvježi
                          </button>
                        </div>

                        {appointmentsLoadingByScene[scene.id] && (
                          <p className="text-[11px] text-slate-600">
                            Učitavanje termina...
                          </p>
                        )}

                        {appointmentsErrorByScene[scene.id] && (
                          <p className="text-[11px] text-red-700">
                            {appointmentsErrorByScene[scene.id]}
                          </p>
                        )}

                        {!appointmentsLoadingByScene[scene.id] &&
                          !appointmentsErrorByScene[scene.id] &&
                          (!appointmentsByScene[scene.id] ||
                            appointmentsByScene[scene.id].length === 0) && (
                            <p className="text-[11px] text-slate-600">
                              Nema definiranih termina za ovu scenu.
                            </p>
                          )}

                        {!appointmentsLoadingByScene[scene.id] &&
                          !appointmentsErrorByScene[scene.id] &&
                          appointmentsByScene[scene.id] &&
                          appointmentsByScene[scene.id].length > 0 && (
                            <ul className="mt-2 space-y-2">
                              {appointmentsByScene[scene.id].map((appointment) => (
                                <li
                                  key={appointment.id}
                                  className="flex flex-col gap-1 rounded border border-slate-200 bg-white px-2 py-1.5"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] text-slate-700">
                                      {new Date(
                                        appointment.scheduled_at
                                      ).toLocaleString("hr-HR")}
                                    </span>
                                    <span
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                        appointment.status === "scheduled"
                                          ? "border-blue-300 bg-blue-50 text-blue-700"
                                          : appointment.status === "completed"
                                          ? "border-green-300 bg-green-50 text-green-700"
                                          : "border-red-300 bg-red-50 text-red-700"
                                      }`}
                                    >
                                      {appointment.status === "scheduled"
                                        ? "Zakazano"
                                        : appointment.status === "completed"
                                        ? "Održano"
                                        : appointment.status === "cancelled"
                                        ? "Otkazano"
                                        : appointment.status}
                                    </span>
                                  </div>
                                  {appointment.location_preference && (
                                    <span className="text-[11px] text-slate-600">
                                      Način kontakta: {formatLocationPreference(appointment.location_preference)}
                                    </span>
                                  )}
                                  {appointment.vr_link && (
                                    <a
                                      href={appointment.vr_link}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-[11px] text-blue-600 hover:text-blue-800 underline"
                                    >
                                      VR link za klijenta
                                    </a>
                                  )}
                                  {appointment.notes && (
                                    <span className="text-[11px] text-slate-600">
                                      {appointment.notes}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}

                        {/* Forma za novi termin */}
                        <form
                          onSubmit={(e) => handleCreateAppointment(scene.id, e)}
                          className="admin-interiors-no-print mt-4 space-y-2 border-t border-slate-200 pt-3"
                        >
                          <div className="grid gap-2 sm:grid-cols-3">
                            <div>
                              <label
                                htmlFor={`appointment-datetime-${scene.id}`}
                                className="block text-[11px] font-medium text-slate-700 mb-1"
                              >
                                Datum i vrijeme
                              </label>
                              <input
                                id={`appointment-datetime-${scene.id}`}
                                type="datetime-local"
                                value={
                                  newAppointmentByScene[scene.id]?.scheduledAt ||
                                  ""
                                }
                                onChange={(e) =>
                                  updateNewAppointmentForm(scene.id, {
                                    scheduledAt: e.target.value,
                                  })
                                }
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                                required
                              />
                            </div>

                            <div>
                              <label
                                htmlFor={`appointment-status-${scene.id}`}
                                className="block text-[11px] font-medium text-slate-700 mb-1"
                              >
                                Status
                              </label>
                              <select
                                id={`appointment-status-${scene.id}`}
                                value={
                                  newAppointmentByScene[scene.id]?.status ||
                                  "scheduled"
                                }
                                onChange={(e) =>
                                  updateNewAppointmentForm(scene.id, {
                                    status: e.target.value as VrAppointmentStatus,
                                  })
                                }
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                                required
                              >
                                <option value="scheduled">Zakazano</option>
                                <option value="completed">Završeno</option>
                                <option value="cancelled">Otkazano</option>
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor={`appointment-location-${scene.id}`}
                                className="block text-[11px] font-medium text-slate-700 mb-1"
                              >
                                Način kontakta
                              </label>
                              <select
                                id={`appointment-location-${scene.id}`}
                                value={
                                  newAppointmentByScene[scene.id]?.locationPreference ||
                                  "online"
                                }
                                onChange={(e) =>
                                  updateNewAppointmentForm(scene.id, {
                                    locationPreference: e.target.value,
                                  })
                                }
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                              >
                                <option value="online">Online (Meet/Zoom)</option>
                                <option value="showroom">VR showroom / Ani's Studio</option>
                                <option value="client_home">Na lokaciji klijenta</option>
                                <option value="other">Drugo</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid gap-2 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={`appointment-vrlink-${scene.id}`}
                                className="block text-[11px] font-medium text-slate-700 mb-1"
                              >
                                VR link
                              </label>
                              <input
                                id={`appointment-vrlink-${scene.id}`}
                                type="url"
                                value={
                                  newAppointmentByScene[scene.id]?.vrLink || ""
                                }
                                onChange={(e) =>
                                  updateNewAppointmentForm(scene.id, {
                                    vrLink: e.target.value,
                                  })
                                }
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                                placeholder="https://..."
                              />
                            </div>

                            <div>
                              <label
                                htmlFor={`appointment-notes-${scene.id}`}
                                className="block text-[11px] font-medium text-slate-700 mb-1"
                              >
                                Napomene (opcionalno)
                              </label>
                              <textarea
                                id={`appointment-notes-${scene.id}`}
                                value={
                                  newAppointmentByScene[scene.id]?.notes || ""
                                }
                                onChange={(e) =>
                                  updateNewAppointmentForm(scene.id, {
                                    notes: e.target.value,
                                  })
                                }
                                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                                rows={1}
                                placeholder="Dodatne napomene..."
                              />
                            </div>
                          </div>

                          <button
                            type="submit"
                            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                          >
                            Dodaj termin
                          </button>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {/* Forma za dodavanje nove VR scene */}
              <div className="admin-interiors-no-print mt-4 border-t border-slate-200 pt-4">
                <form onSubmit={handleCreateVrScene} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="scene-type"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Tip scene
                      </label>
                      <select
                        id="scene-type"
                        value={newSceneType}
                        onChange={(e) =>
                          setNewSceneType(e.target.value as VrSceneType | "")
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        required
                      >
                        <option value="">Odaberi tip</option>
                        <option value="simlab_package">SimLab paket</option>
                        <option value="webxr_scene">WebXR scena</option>
                        <option value="video_tour">Video tura</option>
                        <option value="image_gallery">Galerija slika</option>
                        <option value="other">Ostalo</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="scene-title"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Naslov
                      </label>
                      <input
                        id="scene-title"
                        type="text"
                        value={newSceneTitle}
                        onChange={(e) => setNewSceneTitle(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        placeholder="Npr. Glavna scena"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="scene-url"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        URL
                      </label>
                      <input
                        id="scene-url"
                        type="url"
                        value={newSceneUrl}
                        onChange={(e) => setNewSceneUrl(e.target.value)}
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400"
                        placeholder="https://..."
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isCreatingVrScene}
                    className={`inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 ${
                      isCreatingVrScene
                        ? "opacity-50 cursor-not-allowed"
                        : ""
                    }`}
                  >
                    {isCreatingVrScene ? "Dodavanje..." : "Dodaj VR scenu"}
                  </button>
                </form>
              </div>
            </section>
            )}

            {/* Opasna zona */}
            <section className="admin-interiors-no-print rounded-lg border border-red-200 bg-red-50/40 p-4">
              <h2 className="text-sm font-semibold text-red-900">
                Opasna zona
              </h2>
              <p className="mt-1 text-xs text-red-800/80">
                Trajno brisanje koristi se samo za testne projekte, duplikate ili pogrešne upite.
                Brisanjem se uklanja projekt i povezane datoteke.{" "}
                <span className="font-medium">Ova radnja se ne može poništiti.</span>
              </p>

              {/* Storage warning (post-delete, shown before navigation) */}
              {deleteStorageWarning && deleteStorageWarning.length > 0 && (
                <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <p className="font-medium">
                    Projekt je obrisan, ali neke datoteke nisu uklonjene iz pohrane i možda zahtijevaju ručno čišćenje:
                  </p>
                  <ul className="mt-1 list-disc pl-4 space-y-0.5">
                    {deleteStorageWarning.map((msg, i) => (
                      <li key={i} className="break-all">{msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* DB error */}
              {deleteError && (
                <div className="mt-3 rounded-md border border-red-300 bg-red-100 px-3 py-2 text-xs text-red-900">
                  <span className="font-medium">Greška pri brisanju: </span>
                  {deleteError}
                </div>
              )}

              {!showDeleteConfirm && !isDeleting && !deleteStorageWarning && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setShowDeleteConfirm(true);
                  }}
                  className="mt-3 inline-flex items-center rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 shadow-sm hover:bg-red-50"
                >
                  Trajno obriši projekt
                </button>
              )}

              {showDeleteConfirm && !isDeleting && !deleteStorageWarning && (
                <div className="mt-3 rounded-md border border-red-300 bg-white px-4 py-3 space-y-3">
                  <p className="text-xs text-slate-800">
                    Jeste li sigurni da želite trajno obrisati ovaj projekt i sve povezane datoteke?{" "}
                    <span className="font-semibold text-red-700">Ova radnja se ne može poništiti.</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDeleteProject}
                      className="inline-flex items-center rounded-md border border-red-400 bg-red-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-red-700"
                    >
                      Da, obriši trajno
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeleteError(null);
                      }}
                      className="inline-flex items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                    >
                      Odustani
                    </button>
                  </div>
                </div>
              )}

              {isDeleting && (
                <p className="mt-3 text-xs text-slate-600">
                  Brisanje projekta i datoteka...
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
    </>
  );
};

type InfoRowProps = {
  label: string;
  value: string | React.ReactNode;
};

const InfoRow: React.FC<InfoRowProps> = ({ label, value }) => (
  <div className="flex flex-col">
    <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
      {label}
    </span>
    <span className="text-sm text-slate-900">{value}</span>
  </div>
);

function mapVrLocation(
  value: Project["vr_location_preference"]
): string {
  switch (value) {
    case "studio":
      return "Ani's studio";
    case "client_home":
      return "Kod klijenta doma";
    case "unsure":
      return "Nisam siguran";
    default:
      return "—";
  }
}

function mapVrPackage(
  value: Project["vr_package_preference"]
): string {
  switch (value) {
    case "3d_vr":
      return "3D projekt + VR obilazak";
    case "3d_vr_online":
      return "3D + VR + online";
    case "unsure":
      return "Nisam siguran";
    default:
      return "—";
  }
}

function mapFileTypeLabel(fileType: ProjectFile["file_type"]): string {
  switch (fileType) {
    case "plan":
      return "Tlocrt";
    case "inspiration":
      return "Inspiracija";
    case "space_photo":
      return "Fotografije prostora";
    case "kitchen_sketch":
      return "Skica kuhinje";
    case "carpenter_3d_export":
      return "3D export stolara";
    case "vr_asset":
      return "VR asset";
    case "other":
      return "Ostalo";
    default:
      return fileType;
  }
}

function mapVrSceneType(sceneType: VrSceneType): string {
  switch (sceneType) {
    case "simlab_package":
      return "SimLab paket";
    case "webxr_scene":
      return "WebXR scena";
    case "video_tour":
      return "Video tura";
    case "image_gallery":
      return "Galerija slika";
    case "other":
      return "Ostalo";
    default:
      return sceneType;
  }
}

export default AdminInteriorsProjectDetailPage;

