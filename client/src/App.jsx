import { useEffect, useRef, useState } from "react";
import * as tus from "tus-js-client";

const STORAGE_KEY = "tus-active-upload";

export default function App() {
  const uploadRef = useRef(null);

  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Idle");
  const [paused, setPaused] = useState(false);
  const [fileInfo, setFileInfo] = useState(null);
  const [hasPendingUpload, setHasPendingUpload] = useState(false);

  /* ---------- Restore state on refresh ---------- */
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const data = JSON.parse(saved);
      setProgress(data.progress || 0);
      setFileInfo(data.fileInfo);
      setHasPendingUpload(true);
      setStatus("⚠ Unfinished upload detected");
    }
  }, []);

  /* ---------- Start / Resume upload ---------- */
  const startUpload = async (file) => {
    if (!file) return;

    const info = {
      name: file.name,
      size: (file.size / (1024 * 1024)).toFixed(2) + " MB",
    };

    setFileInfo(info);
    setStatus("Preparing upload...");
    setPaused(false);

    const upload = new tus.Upload(file, {
      endpoint: "http://localhost:5000/files",
      retryDelays: [0, 1000, 3000, 5000],
      metadata: {
        filename: file.name,
        filetype: file.type,
      },

      onError(err) {
        console.error(err);
        setStatus("⚠ Network issue – auto-resuming");
      },

      onProgress(bytesUploaded, bytesTotal) {
        const percent = Math.floor((bytesUploaded / bytesTotal) * 100);
        setProgress(percent);

        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            progress: percent,
            fileInfo: info,
          })
        );

        setStatus("⬆ Uploading...");
      },

      onSuccess() {
        setProgress(100);
        localStorage.removeItem(STORAGE_KEY);
        setHasPendingUpload(false);
        setStatus("✅ Upload completed");
      },
    });

    const previousUploads = await upload.findPreviousUploads();
    if (previousUploads.length) {
      upload.resumeFromPreviousUpload(previousUploads[0]);
      setStatus("♻ Resuming previous upload");
    }

    upload.start();
    uploadRef.current = upload;
  };

  /* ---------- Pause ---------- */
  const pauseUpload = () => {
    uploadRef.current?.abort();
    setPaused(true);
    setStatus("⏸ Paused");
  };

  /* ---------- Resume ---------- */
  const resumeUpload = () => {
    uploadRef.current?.start();
    setPaused(false);
    setStatus("⬆ Uploading...");
  };

  /* ---------- Cancel ---------- */
  const cancelUpload = () => {
    uploadRef.current?.abort();
    uploadRef.current = null;
    localStorage.removeItem(STORAGE_KEY);
    setProgress(0);
    setFileInfo(null);
    setPaused(false);
    setHasPendingUpload(false);
    setStatus("❌ Upload cancelled");
  };

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <h2>📤 Resumable Upload</h2>

        {hasPendingUpload && (
          <p style={styles.warning}>
            ⚠ Unfinished upload found — select the same file to resume
          </p>
        )}

        <input
          type="file"
          onChange={(e) => startUpload(e.target.files[0])}
        />

        {fileInfo && (
          <div style={styles.fileInfo}>
            <span>{fileInfo.name}</span>
            <span>{fileInfo.size}</span>
          </div>
        )}

        {/* Progress Bar */}
        <div style={styles.progressTrack}>
          <div
            style={{
              ...styles.progressFill,
              width: `${progress}%`,
            }}
          >
            {progress > 5 && <span>{progress}%</span>}
          </div>
        </div>

        <p>{status}</p>

        {uploadRef.current && (
          <div style={styles.buttons}>
            {!paused ? (
              <button onClick={pauseUpload}>⏸ Pause</button>
            ) : (
              <button onClick={resumeUpload}>▶ Resume</button>
            )}
            <button onClick={cancelUpload} style={styles.cancel}>
              ❌ Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- STYLES ---------- */

const styles = {
  page: {
    minHeight: "100vh",
    background: "#0f172a",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    fontFamily: "system-ui",
  },
  card: {
    width: 420,
    background: "#020617",
    padding: 24,
    borderRadius: 12,
    color: "#e5e7eb",
  },
  warning: {
    fontSize: 13,
    color: "#facc15",
    marginBottom: 10,
  },
  fileInfo: {
    display: "flex",
    justifyContent: "space-between",
    marginTop: 10,
    fontSize: 14,
  },
  progressTrack: {
    height: 22,
    background: "#1e293b",
    borderRadius: 12,
    overflow: "hidden",
    marginTop: 12,
  },
  progressFill: {
    height: "100%",
    background: "linear-gradient(90deg,#22c55e,#4ade80)",
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingRight: 8,
    fontWeight: "bold",
  },
  buttons: {
    display: "flex",
    justifyContent: "center",
    gap: 10,
    marginTop: 10,
  },
  cancel: {
    background: "#ef4444",
    border: "none",
    padding: "6px 12px",
    borderRadius: 6,
    cursor: "pointer",
  },
};
