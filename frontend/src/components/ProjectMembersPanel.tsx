import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Mail, UserPlus, Users } from "lucide-react";
import { api } from "@/utils/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Notice } from "@/components/ui/notice";
import { EmptyState } from "@/components/ui/empty-state";
import type { ProjectMember, Role } from "@/types/project";
import { errorMessage } from "@/lib/errors";
import { cn, initialsOf } from "@/lib/utils";

const roleName: Partial<Record<Role, string>> = {
  business_user: "Tester",
  business_owner: "Business owner",
};

// Same role colours as the sidebar avatars.
const roleStyle: Record<Role, { avatar: string; pill: string }> = {
  business_user: { avatar: "bg-emerald-600 text-white", pill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
  pm_ba: { avatar: "bg-blue-600 text-white", pill: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  business_owner: { avatar: "bg-violet-600 text-white", pill: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300" },
  admin: { avatar: "bg-slate-700 text-white", pill: "bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300" },
};

interface Candidate {
  id: string;
  email: string;
  displayName: string | null;
  role: Role;
}

const initials = (m: { displayName: string | null; email: string }) =>
  initialsOf(m.displayName, m.email.split("@")[0]);

/**
 * Who can see a project. The PM adds testers and business owners; removing
 * someone unassigns their open items in this project.
 */
export function ProjectMembersPanel({ projectId, canManage }: { projectId: string; canManage: boolean }) {
  const { profile } = useAuth();
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickedUserId, setPickedUserId] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // Loading starts true; state is only set once the request settles.
  useEffect(() => {
    let cancelled = false;
    api
      .getProjectMembers(projectId)
      .then((res) => !cancelled && setMembers(res.data || []))
      .catch((err) => !cancelled && setMessage({ tone: "error", text: errorMessage(err, "Couldn't load members.") }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  useEffect(() => {
    if (!canManage) return;
    Promise.all([
      api.getUsers({ role: "business_user", limit: 100 }),
      api.getUsers({ role: "business_owner", limit: 100 }),
    ])
      .then(([testers, owners]) => setCandidates([...(testers.data || []), ...(owners.data || [])]))
      .catch(() => setCandidates([]));
  }, [canManage]);

  const available = useMemo(
    () => candidates.filter((c) => !members.some((m) => m.id === c.id)),
    [candidates, members]
  );

  const addMember = async () => {
    if (!pickedUserId) return;
    setBusyId("add");
    setMessage(null);
    try {
      const res = await api.addProjectMembers(projectId, [pickedUserId]);
      setMembers(res.data || []);
      setPickedUserId("");
      setMessage({ tone: "success", text: "Member added. They can now see this project." });
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err, "Couldn't add that person.") });
    } finally {
      setBusyId(null);
    }
  };

  const removeMember = async (member: ProjectMember) => {
    setBusyId(member.id);
    setMessage(null);
    try {
      const res = await api.removeProjectMember(projectId, member.id);
      const count = res.data?.unassignedItemIds?.length ?? 0;
      setMembers((list) => list.filter((m) => m.id !== member.id));
      setMessage({
        tone: "success",
        text:
          count > 0
            ? `${member.displayName || member.email} was removed. ${count} open item${count === 1 ? " is" : "s are"} now unassigned.`
            : `${member.displayName || member.email} was removed.`,
      });
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err, "Couldn't remove that member.") });
    } finally {
      setBusyId(null);
      setConfirmingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {message && (
        <Notice tone={message.tone} onDismiss={() => setMessage(null)}>
          {message.text}
        </Notice>
      )}

      {canManage && (
        <div className="flex flex-col sm:flex-row gap-2">
          <Select value={pickedUserId} onValueChange={setPickedUserId}>
            <SelectTrigger className="sm:w-80" aria-label="Choose a person to add">
              <SelectValue placeholder={available.length ? "Choose a tester or business owner" : "Everyone is already a member"} />
            </SelectTrigger>
            <SelectContent>
              {available.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.displayName || c.email} ({roleName[c.role]})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={addMember} disabled={!pickedUserId || busyId === "add"}>
            {busyId === "add" ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UserPlus className="h-4 w-4 mr-2" />}
            Add member
          </Button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading members…
        </div>
      ) : members.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No members yet"
          description={canManage ? "Add the testers and business owners working on this client app." : "The project manager hasn't added anyone yet."}
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-xs">
          {members.map((m) => {
            const label = m.displayName || m.email;
            const confirming = confirmingId === m.id;
            return (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className={cn("text-xs font-medium", roleStyle[m.role]?.avatar)}>{initials(m)}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground truncate">{m.email}</p>
                </div>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", roleStyle[m.role]?.pill ?? "bg-muted text-muted-foreground")}>{roleName[m.role] ?? m.role}</span>
                {m.id !== profile?.id && (
                  <Button asChild size="icon-sm" variant="ghost">
                    <Link to={`/messages?to=${m.id}`} aria-label={`Email ${label}`} title={`Email ${label}`}>
                      <Mail aria-hidden />
                    </Link>
                  </Button>
                )}
                {canManage &&
                  (confirming ? (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => removeMember(m)}
                        disabled={busyId === m.id}
                        aria-label={`Confirm removing ${label}`}
                      >
                        {busyId === m.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Remove and unassign"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmingId(null)}>
                        Keep
                      </Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setConfirmingId(m.id)} aria-label={`Remove ${label}`}>
                      Remove
                    </Button>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
