/**
 * A stable colour per project, derived from its id, so a project wears the
 * same chip in the sidebar, tables, cards and breadcrumbs. Hues are chosen to
 * sit apart from the status palette's meanings where possible.
 */

const HUES = [
  { chip: "bg-orange-500", soft: "bg-orange-50 text-orange-700", ring: "ring-orange-500/30" },
  { chip: "bg-teal-500", soft: "bg-teal-50 text-teal-700", ring: "ring-teal-500/30" },
  { chip: "bg-sky-500", soft: "bg-sky-50 text-sky-700", ring: "ring-sky-500/30" },
  { chip: "bg-indigo-500", soft: "bg-indigo-50 text-indigo-700", ring: "ring-indigo-500/30" },
  { chip: "bg-fuchsia-500", soft: "bg-fuchsia-50 text-fuchsia-700", ring: "ring-fuchsia-500/30" },
  { chip: "bg-lime-500", soft: "bg-lime-50 text-lime-800", ring: "ring-lime-500/30" },
  { chip: "bg-pink-500", soft: "bg-pink-50 text-pink-700", ring: "ring-pink-500/30" },
  { chip: "bg-cyan-600", soft: "bg-cyan-50 text-cyan-700", ring: "ring-cyan-600/30" },
] as const;

export type ProjectHue = (typeof HUES)[number];

export function projectHue(id: string | null | undefined): ProjectHue {
  if (!id) return HUES[0];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return HUES[h % HUES.length];
}
