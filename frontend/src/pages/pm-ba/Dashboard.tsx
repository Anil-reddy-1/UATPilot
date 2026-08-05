import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "../../components/Navbar";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";
import { IssuesTab } from "../../components/IssuesTab";

interface BRD {
  id: string;
  title: string;
  originalFilename: string;
  releaseName: string;
  status: "uploaded" | "processing" | "processed" | "failed";
  createdAt: string;
  uploader?: {
    email: string;
    displayName: string | null;
  };
}

export function PmBaDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [brds, setBrds] = useState<BRD[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  
  // Tab state
  const [activeTab, setActiveTab] = useState<"brds" | "issues">("brds");
  
  // Form state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [releaseName, setReleaseName] = useState("");

  // Fetch BRDs on mount
  useEffect(() => {
    fetchBrds();
  }, []);

  const fetchBrds = async () => {
    try {
      setLoading(true);
      const response = await api.getBrds({ page: 1, limit: 50 });
      setBrds(response.data);
    } catch (error: any) {
      console.error("Failed to fetch BRDs:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedExtensions = [".pdf", ".docx", ".txt", ".md"];
      const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
      
      if (!allowedExtensions.includes(ext)) {
        setUploadError(`Invalid file type. Allowed: PDF, DOCX, TXT, MD. Got: ${ext}`);
        setSelectedFile(null);
        return;
      }

      // Validate file size (10MB)
      if (file.size > 10 * 1024 * 1024) {
        setUploadError(`File size exceeds 10MB. Got: ${(file.size / 1024 / 1024).toFixed(2)}MB`);
        setSelectedFile(null);
        return;
      }

      setSelectedFile(file);
      setUploadError("");
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!selectedFile || !title.trim() || !releaseName.trim()) {
      setUploadError("Please fill in all fields and select a file");
      return;
    }

    setUploading(true);
    setUploadError("");
    setUploadSuccess("");

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("title", title.trim());
      formData.append("release_name", releaseName.trim());

      await api.uploadBrd(formData);
      
      setUploadSuccess("BRD uploaded successfully!");
      setSelectedFile(null);
      setTitle("");
      setReleaseName("");
      
      // Reset file input
      const fileInput = document.getElementById("file-input") as HTMLInputElement;
      if (fileInput) fileInput.value = "";
      
      // Refresh BRD list
      fetchBrds();
      
      // Clear success message after 3 seconds
      setTimeout(() => setUploadSuccess(""), 3000);
    } catch (error: any) {
      setUploadError(error.message || "Failed to upload BRD");
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateChecklist = async (brdId: string) => {
    setGeneratingId(brdId);
    try {
      const response = await api.generateChecklist(brdId);
      const checklistId = response.data.checklist.id;
      
      // Navigate to checklist review screen
      navigate(`/checklist/${checklistId}/review`);
    } catch (error: any) {
      alert(`Failed to generate checklist: ${error.message}`);
    } finally {
      setGeneratingId(null);
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "uploaded":
        return "badge-success";
      case "processing":
        return "badge-info";
      case "processed":
        return "badge-success";
      case "failed":
        return "badge-error";
      default:
        return "badge-default";
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const canGenerateChecklist = (brd: BRD) => {
    return brd.status === "uploaded";
  };

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-content">
        <div className="dashboard-header">
          <h1>PM / BA Dashboard</h1>
          <p>Welcome back, {profile?.displayName || profile?.email}. Manage BRDs and UAT cycles.</p>
        </div>

        {/* Tab Navigation */}
        <div style={{ marginBottom: 24, borderBottom: "2px solid var(--border)" }}>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className={`tab-button ${activeTab === "brds" ? "active" : ""}`}
              onClick={() => setActiveTab("brds")}
              style={{
                padding: "12px 24px",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                fontSize: 15,
                fontWeight: 500,
                color: activeTab === "brds" ? "var(--primary)" : "var(--text-secondary)",
                borderBottom: activeTab === "brds" ? "2px solid var(--primary)" : "2px solid transparent",
                marginBottom: -2,
                transition: "all 0.2s",
              }}
            >
              📄 BRDs & Checklists
            </button>
            <button
              className={`tab-button ${activeTab === "issues" ? "active" : ""}`}
              onClick={() => setActiveTab("issues")}
              style={{
                padding: "12px 24px",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                fontSize: 15,
                fontWeight: 500,
                color: activeTab === "issues" ? "var(--primary)" : "var(--text-secondary)",
                borderBottom: activeTab === "issues" ? "2px solid var(--primary)" : "2px solid transparent",
                marginBottom: -2,
                transition: "all 0.2s",
              }}
            >
              🐛 Issues
            </button>
          </div>
        </div>

        {/* BRDs Tab Content */}
        {activeTab === "brds" && (
          <>
            {/* BRD Upload Form */}
            <div className="card" style={{ marginBottom: 24 }}>
              <h2 style={{ marginBottom: 16 }}>Upload Business Requirements Document</h2>
          
          {uploadSuccess && (
            <div className="alert alert-success" style={{ marginBottom: 16 }}>
              {uploadSuccess}
            </div>
          )}
          
          {uploadError && (
            <div className="alert alert-error" style={{ marginBottom: 16 }}>
              {uploadError}
            </div>
          )}

          <form onSubmit={handleUpload}>
            <div className="form-group">
              <label className="form-label" htmlFor="title">
                BRD Title <span style={{ color: "var(--danger)" }}>*</span>
              </label>
              <input
                id="title"
                type="text"
                className="form-input"
                placeholder="e.g., User Authentication Module Requirements"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="release-name">
                Release Name <span style={{ color: "var(--danger)" }}>*</span>
              </label>
              <input
                id="release-name"
                type="text"
                className="form-input"
                placeholder="e.g., Sprint 23, Release 2.5.0"
                value={releaseName}
                onChange={(e) => setReleaseName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="file-input">
                BRD File <span style={{ color: "var(--danger)" }}>*</span>
              </label>
              <input
                id="file-input"
                type="file"
                className="form-input"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleFileChange}
                required
              />
              <small style={{ color: "var(--text-secondary)", display: "block", marginTop: 4 }}>
                Accepted formats: PDF, Word (.docx), Text (.txt), Markdown (.md). Max size: 10MB
              </small>
              {selectedFile && (
                <small style={{ color: "var(--success)", display: "block", marginTop: 4 }}>
                  Selected: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </small>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={uploading || !selectedFile || !title.trim() || !releaseName.trim()}
            >
              {uploading ? "Uploading..." : "Upload BRD"}
            </button>
          </form>
        </div>

        {/* BRD List */}
        <div className="card">
          <h2 style={{ marginBottom: 16 }}>Uploaded BRDs</h2>
          
          {loading ? (
            <div style={{ textAlign: "center", padding: 40 }}>
              <div className="spinner" />
              <p style={{ marginTop: 16 }}>Loading BRDs...</p>
            </div>
          ) : brds.length === 0 ? (
            <div style={{ textAlign: "center", padding: 40 }}>
              <p style={{ color: "var(--text-secondary)" }}>
                No BRDs uploaded yet. Upload your first BRD above to get started.
              </p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Release</th>
                    <th>File</th>
                    <th>Status</th>
                    <th>Uploaded</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {brds.map((brd) => (
                    <tr key={brd.id}>
                      <td>
                        <strong>{brd.title}</strong>
                      </td>
                      <td>{brd.releaseName}</td>
                      <td>
                        <small style={{ color: "var(--text-secondary)" }}>
                          {brd.originalFilename}
                        </small>
                      </td>
                      <td>
                        <span className={`badge ${getStatusBadgeClass(brd.status)}`}>
                          {brd.status}
                        </span>
                      </td>
                      <td>{formatDate(brd.createdAt)}</td>
                      <td>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => handleGenerateChecklist(brd.id)}
                          disabled={!canGenerateChecklist(brd) || generatingId === brd.id}
                        >
                          {generatingId === brd.id ? "Generating..." : "Generate Checklist"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
          </>
        )}

        {/* Issues Tab Content */}
        {activeTab === "issues" && <IssuesTab />}
      </div>
    </div>
  );
}
