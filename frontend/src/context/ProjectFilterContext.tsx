import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/utils/api";
import { useAuth } from "@/context/AuthContext";
import type { ProjectSummary } from "@/types/project";

const STORAGE_KEY = "uatpilot.projectFilter";

interface ProjectFilterValue {
  projects: ProjectSummary[];
  /** null = all projects */
  selectedProjectId: string | null;
  selectedProject: ProjectSummary | null;
  setSelectedProjectId: (id: string | null) => void;
  reloadProjects: () => Promise<void>;
  loading: boolean;
}

const ProjectFilterContext = createContext<ProjectFilterValue | null>(null);

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStored(id: string | null) {
  try {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode or blocked storage: the filter just won't persist */
  }
}

export function ProjectFilterProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedProjectId, setSelected] = useState<string | null>(readStored);
  // Starts true so pages show "loading" rather than an empty list on first render.
  const [loading, setLoading] = useState(true);

  // Sets state only after the request settles, so it can run from an effect.
  const fetchProjects = useCallback(async () => {
    if (!profile) return;
    return api
      .getProjects()
      .then((res) => {
        const list: ProjectSummary[] = res.data || [];
        setProjects(list);
        // Drop a remembered project the user can no longer see
        setSelected((current) => (current && !list.some((p) => p.id === current) ? null : current));
      })
      .catch(() => setProjects([]))
      .finally(() => setLoading(false));
  }, [profile]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const reloadProjects = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    await fetchProjects();
  }, [profile, fetchProjects]);

  const setSelectedProjectId = useCallback((id: string | null) => {
    setSelected(id);
    writeStored(id);
  }, []);

  const value = useMemo(
    () => ({
      projects,
      selectedProjectId,
      selectedProject: projects.find((p) => p.id === selectedProjectId) ?? null,
      setSelectedProjectId,
      reloadProjects,
      // Nothing is loading while signed out.
      loading: Boolean(profile) && loading,
    }),
    [projects, selectedProjectId, setSelectedProjectId, reloadProjects, loading, profile]
  );

  return <ProjectFilterContext.Provider value={value}>{children}</ProjectFilterContext.Provider>;
}

export function useProjectFilter(): ProjectFilterValue {
  const ctx = useContext(ProjectFilterContext);
  if (!ctx) {
    return {
      projects: [],
      selectedProjectId: null,
      selectedProject: null,
      setSelectedProjectId: () => {},
      reloadProjects: async () => {},
      loading: false,
    };
  }
  return ctx;
}
