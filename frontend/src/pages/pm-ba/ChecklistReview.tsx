import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";

import { api } from "@/utils/api";
import { Loader2 } from "lucide-react";

interface ChecklistItem {
  id: string;
  checklistId: string;
  sourceAcReference: string;
  description: string;
  status: string;
  assignedTo: string | null;
  dueAt: string | null;
  createdAt: string;
  assignee?: {
    id: string;
    email: string;
    displayName: string | null;
  } | null;
}

interface Checklist {
  id: string;
  brdId: string;
  releaseName: string;
  generatedByModel: string;
  status: "draft" | "active" | "archived";
  createdAt: string;
  brd?: {
    id: string;
    title: string;
  };
}

interface User {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
}

interface Progress {
  pending: number;
  in_progress: number;
  completed: number;
  blocked: number;
  issue_raised: number;
  total: number;
  percentComplete: number;
  notCompleted?: number; // Calculated client-side
}

export function ChecklistReview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  
  const [checklist, setChecklist] = useState<Checklist | null>(null);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [businessUsers, setBusinessUsers] = useState<User[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editSourceRef, setEditSourceRef] = useState("");
  const [editDueAt, setEditDueAt] = useState("");
  
  // Finalizing state
  const [finalizing, setFinalizing] = useState(false);
  
  // Assignment state
  const [assigningId, setAssigningId] = useState<string | null>(null);
  
  // Sign-off generation state
  const [generatingSignoff, setGeneratingSignoff] = useState(false);

  useEffect(() => {
    if (id) {
      fetchChecklist();
      fetchBusinessUsers();
      if (checklist?.status === "active") {
        fetchProgress();
      }
    }
  }, [id, checklist?.status]);

  const fetchChecklist = async () => {
    try {
      setLoading(true);
      const response = await api.getChecklist(id!);
      setChecklist(response.data.checklist);
      setItems(response.data.items);
    } catch (error: any) {
      setError(error.message || "Failed to load checklist");
    } finally {
      setLoading(false);
    }
  };

  const fetchBusinessUsers = async () => {
    try {
      const response = await api.getUsers({ role: "business_user", limit: 100 });
      console.log("Business users API response:", response);
      setBusinessUsers(response.data || []);
    } catch (error: any) {
      console.error("Failed to fetch business users:", error);
    }
  };

  const fetchProgress = async () => {
    try {
      const response = await api.getChecklistProgress(id!);
      const progressData = response.data.progress;
      // Calculate notCompleted
      progressData.notCompleted = progressData.total - progressData.completed;
      setProgress(progressData);
    } catch (error: any) {
      console.error("Failed to fetch progress:", error);
    }
  };

  const startEditing = (item: ChecklistItem) => {
    setEditingId(item.id);
    setEditDescription(item.description);
    setEditSourceRef(item.sourceAcReference);
    setEditDueAt(item.dueAt || "");
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditDescription("");
    setEditSourceRef("");
    setEditDueAt("");
  };

  const saveEdit = async (itemId: string) => {
    try {
      await api.updateChecklistItem(itemId, {
        description: editDescription.trim(),
        sourceAcReference: editSourceRef.trim(),
        dueAt: editDueAt || null,
      });
      
      // Update local state
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { 
                ...item, 
                description: editDescription.trim(), 
                sourceAcReference: editSourceRef.trim(),
                dueAt: editDueAt || null,
              }
            : item
        )
      );
      
      cancelEditing();
    } catch (error: any) {
      alert(`Failed to update item: ${error.message}`);
    }
  };

  const deleteItem = async (itemId: string) => {
    if (!confirm("Are you sure you want to delete this checklist item?")) {
      return;
    }

    try {
      await api.deleteChecklistItem(itemId);
      
      // Update local state
      setItems((prev) => prev.filter((item) => item.id !== itemId));
    } catch (error: any) {
      alert(`Failed to delete item: ${error.message}`);
    }
  };

  const finalizeChecklist = async () => {
    if (!confirm("Finalize this checklist? It will be set to 'active' status and ready for assignment.")) {
      return;
    }

    setFinalizing(true);
    try {
      await api.updateChecklistStatus(checklist!.id, "active");
      
      // Refresh checklist to show updated status
      await fetchChecklist();
    } catch (error: any) {
      alert(`Failed to finalize checklist: ${error.message}`);
    } finally {
      setFinalizing(false);
    }
  };

  const handleAssign = async (itemId: string, userId: string) => {
    setAssigningId(itemId);
    try {
      await api.assignChecklistItem(itemId, userId);
      
      // Update local state
      const assignedUser = businessUsers.find((u) => u.id === userId);
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { 
                ...item, 
                assignedTo: userId,
                assignee: assignedUser ? {
                  id: assignedUser.id,
                  email: assignedUser.email,
                  displayName: assignedUser.displayName,
                } : null,
              }
            : item
        )
      );
      
      // Refresh progress if checklist is active
      if (checklist?.status === "active") {
        fetchProgress();
      }
    } catch (error: any) {
      alert(`Failed to assign item: ${error.message}`);
    } finally {
      setAssigningId(null);
    }
  };

  const handleGenerateSignoff = async () => {
    if (!confirm("Generate AI sign-off summary? This will create a report for business owner approval.")) {
      return;
    }

    setGeneratingSignoff(true);
    try {
      const response = await api.generateSignoff(checklist!.id);
      const signoffId = response.data.id;
      
      alert("Sign-off generated successfully! Redirecting to sign-off review...");
      navigate(`/dashboard/pm-ba/signoff/${signoffId}`);
    } catch (error: any) {
      alert(`Failed to generate sign-off: ${error.message}`);
    } finally {
      setGeneratingSignoff(false);
    }
  };

  // Check if checklist is ready for sign-off (BR-001 validation)
  const canGenerateSignoff = () => {
    if (!progress) return { ready: false, reason: "Loading progress..." };
    
    // All items must be completed
    if (progress.total === 0) {
      return { ready: false, reason: "Checklist has no items" };
    }
    
    if ((progress.notCompleted ?? 0) > 0) {
      return {
        ready: false,
        reason: `${progress.notCompleted} item(s) not completed (pending: ${progress.pending}, in_progress: ${progress.in_progress}, blocked: ${progress.blocked}, issue_raised: ${progress.issue_raised})`,
      };
    }
    
    // No open/assigned issues (checked server-side, but we don't have this data here)
    // The backend will enforce this, so we just check completion
    
    return { ready: true, reason: "" };
  };

  const signoffReadiness = canGenerateSignoff();

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin mb-2" />
        <p className="text-sm">Loading checklist…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 max-w-6xl mx-auto space-y-4">
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
        <button className="text-sm underline text-muted-foreground" onClick={() => navigate("/dashboard/pm-ba")}>
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  if (!checklist) {
    return null;
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
        <div className="dashboard-header">
          <div>
            <h1>{checklist?.status === "draft" ? "Review Generated Checklist" : "Manage Checklist"}</h1>
            <p style={{ color: "var(--text-secondary)", marginTop: 8 }}>
              {checklist?.status === "draft"
                ? "Review and edit checklist items before finalizing. Source references are visible for traceability."
                : "Assign items to business users and track progress."}
            </p>
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <button className="btn btn-outline" onClick={() => navigate("/dashboard/pm-ba")}>
              {checklist?.status === "draft" ? "Cancel" : "Back to Dashboard"}
            </button>
            {checklist?.status === "draft" && (
              <button
                className="btn btn-primary"
                onClick={finalizeChecklist}
                disabled={finalizing || items.length === 0}
              >
                {finalizing ? "Finalizing..." : "Finalize Checklist"}
              </button>
            )}
          </div>
        </div>

        {/* Checklist Metadata */}
        <div className="bg-card text-card-foreground border rounded-xl shadow-sm p-6 mb-6">
          <h3 className="font-semibold text-lg mb-4">Checklist Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">BRD Title</p>
              <p className="font-medium">{checklist.brd?.title || "Unknown"}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Release</p>
              <p className="font-medium">{checklist.releaseName}</p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Status</p>
              <div>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${checklist.status === "active" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300"}`}>
                  {checklist.status}
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Item Count</p>
              <p className="font-medium">{items.length} items</p>
            </div>
          </div>
        </div>

        {/* Progress Stats (only show for active checklists) */}
        {checklist?.status === "active" && progress && (
          <div className="bg-card text-card-foreground border rounded-xl shadow-sm p-6 mb-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
              <h3 className="font-semibold text-lg m-0">Progress Overview</h3>
              
              {/* Generate Sign-Off Button (FR-009) */}
              <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                {!signoffReadiness.ready && (
                  <div className="text-sm text-amber-600 dark:text-amber-500 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 rounded-md flex items-center gap-1.5">
                    <span className="font-semibold">Not Ready:</span> {signoffReadiness.reason}
                  </div>
                )}
                <button
                  className="btn btn-primary whitespace-nowrap"
                  onClick={handleGenerateSignoff}
                  disabled={!signoffReadiness.ready || generatingSignoff}
                  style={{ opacity: !signoffReadiness.ready ? 0.6 : 1 }}
                >
                  {generatingSignoff ? "Generating..." : "Generate Sign-Off"}
                </button>
              </div>
            </div>
            
            {/* Progress Bar */}
            <div className="mb-8">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium">Completion</span>
                <span className="text-sm font-bold text-primary">
                  {progress.percentComplete}%
                </span>
              </div>
              <div className="w-full h-3 bg-secondary rounded-full overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-500 ease-out"
                  style={{ width: `${progress.percentComplete}%` }} 
                />
              </div>
            </div>

            {/* Status Counts */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 bg-muted/50 rounded-lg text-center">
                <div className="text-3xl font-bold text-emerald-600">{progress.completed}</div>
                <div className="text-xs text-muted-foreground mt-1 uppercase tracking-wider font-medium">Completed</div>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg text-center">
                <div className="text-3xl font-bold text-blue-600">{progress.in_progress}</div>
                <div className="text-xs text-muted-foreground mt-1 uppercase tracking-wider font-medium">In Progress</div>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg text-center">
                <div className="text-3xl font-bold text-slate-600">{progress.pending}</div>
                <div className="text-xs text-muted-foreground mt-1 uppercase tracking-wider font-medium">Pending</div>
              </div>
              <div className="p-4 bg-muted/50 rounded-lg text-center">
                <div className="text-3xl font-bold text-amber-600">{progress.blocked}</div>
                <div className="text-xs text-muted-foreground mt-1 uppercase tracking-wider font-medium">Blocked</div>
              </div>
            </div>
          </div>
        )}

        {/* Checklist Items */}
        <div className="bg-card text-card-foreground border rounded-xl shadow-sm p-6">
          <h3 className="font-semibold text-lg mb-6">Checklist Items ({items.length})</h3>
          
          {items.length === 0 ? (
            <div className="text-center py-12 px-4 border-2 border-dashed rounded-lg">
              <p className="text-muted-foreground">
                No items in this checklist. All items may have been deleted.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {items.map((item, index) => (
                <div
                  key={item.id}
                  className={`border rounded-xl p-5 transition-colors ${
                    editingId === item.id ? "border-primary bg-primary/5 dark:bg-primary/10 shadow-sm" : "bg-card hover:bg-muted/30"
                  }`}
                >
                  {editingId === item.id ? (
                    // Edit mode
                    <div className="space-y-4">
                      <div>
                        <label className="text-sm font-medium mb-1.5 block">
                          Description
                        </label>
                        <textarea
                          className="form-input min-h-[80px]"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          rows={3}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium mb-1.5 block">
                          Source Reference (required for traceability)
                        </label>
                        <input
                          className="form-input"
                          value={editSourceRef}
                          onChange={(e) => setEditSourceRef(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium mb-1.5 block">
                          Due Date (optional)
                        </label>
                        <input
                          type="datetime-local"
                          className="form-input"
                          value={editDueAt}
                          onChange={(e) => setEditDueAt(e.target.value)}
                        />
                      </div>
                      <div className="flex gap-2 pt-2">
                        <button className="btn btn-primary" onClick={() => saveEdit(item.id)}>
                          Save Changes
                        </button>
                        <button className="btn btn-outline" onClick={cancelEditing}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    // View mode
                    <div className="space-y-4">
                      <div className="flex justify-between items-start">
                        <div className="font-semibold text-muted-foreground text-xs uppercase tracking-wider">
                          Item #{index + 1}
                        </div>
                        <div className="flex gap-2">
                          {checklist?.status === "draft" && (
                            <>
                              <button
                                className="btn btn-outline h-8 px-3 text-xs"
                                onClick={() => startEditing(item)}
                              >
                                Edit
                              </button>
                              <button
                                className="btn btn-error h-8 px-3 text-xs"
                                onClick={() => deleteItem(item.id)}
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      
                      <div>
                        <div className="text-sm leading-relaxed whitespace-pre-wrap">
                          {item.description}
                        </div>
                      </div>
                      
                      {/* Assignment and Due Date (only for active checklists) */}
                      {checklist?.status === "active" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
                          <div>
                            <label className="text-xs font-medium mb-1.5 block text-muted-foreground uppercase tracking-wider">
                              Assigned To
                            </label>
                            <select
                              className="form-input text-sm"
                              value={item.assignedTo || ""}
                              onChange={(e) => handleAssign(item.id, e.target.value)}
                              disabled={assigningId === item.id}
                            >
                              <option value="">— Not Assigned —</option>
                              {businessUsers.map((user) => (
                                <option key={user.id} value={user.id}>
                                  {user.displayName || user.email}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="text-xs font-medium mb-1.5 block text-muted-foreground uppercase tracking-wider">
                              Due Date
                            </label>
                            <div className="text-sm px-3 py-2 bg-muted rounded-md border border-border flex items-center min-h-9">
                              {item.dueAt ? new Date(item.dueAt).toLocaleString() : "Not set"}
                            </div>
                          </div>
                        </div>
                      )}
                      
                      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3 mt-4">
                        <div className="text-xs font-bold text-blue-700 dark:text-blue-400 mb-1 flex items-center gap-1.5">
                          📌 Source Reference (Traceability)
                        </div>
                        <div className="text-sm italic text-blue-800 dark:text-blue-300">
                          "{item.sourceAcReference}"
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Instructions */}
        {checklist?.status === "draft" && (
          <div className="bg-slate-50 dark:bg-slate-900 border rounded-xl shadow-sm p-6 mt-6">
            <h4 className="font-semibold text-base mb-2">Human Review Required</h4>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Review each checklist item for accuracy and completeness. The <strong>source reference</strong> shows 
              which part of the BRD each item came from - this is your safeguard against AI hallucination. 
              Edit or delete items as needed before finalizing.
            </p>
          </div>
        )}
    </div>
  );
}
