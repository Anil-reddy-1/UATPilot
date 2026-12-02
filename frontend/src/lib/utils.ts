import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Avatar initials: first letters of the last two words ("Priya Shah" → "PS"), else the first two letters. */
export function initialsOf(name: string | null | undefined, fallback?: string | null): string {
  const source = (name || fallback || "").trim();
  if (!source) return "U";
  const words = source.split(/[\s._@-]+/).filter(Boolean);
  if (words.length >= 2) return (words[words.length - 2][0] + words[words.length - 1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
