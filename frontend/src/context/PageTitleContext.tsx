import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Lets a page name itself in the top bar (e.g. the project's name instead of "Project").
 * The top bar falls back to its route-based label when no page has set one.
 */
type PageTitleContextValue = {
  title: string | null;
  setTitle: (title: string | null) => void;
};

const PageTitleContext = createContext<PageTitleContextValue>({ title: null, setTitle: () => {} });

export function PageTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  return <PageTitleContext.Provider value={{ title, setTitle }}>{children}</PageTitleContext.Provider>;
}

export function usePageTitleValue() {
  return useContext(PageTitleContext).title;
}

/** Call from a page with its display name; pass null/undefined while it's still loading. */
export function usePageTitle(title: string | null | undefined) {
  const { setTitle } = useContext(PageTitleContext);
  useEffect(() => {
    setTitle(title || null);
    return () => setTitle(null);
  }, [title, setTitle]);
}
