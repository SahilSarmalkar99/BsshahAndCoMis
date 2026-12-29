export default function LoadingSpinner({ label = "Loading…", size = "md", inline = false, className = "" }) {
  // Keep compact indicators inside buttons and dense table controls.
  if (inline) {
    const sizes = {
      sm: "loading-spinner-sm",
      md: "loading-spinner-md",
      lg: "loading-spinner-lg",
      xl: "loading-spinner-xl"
    };

    return (
      <span role="status" aria-live="polite" className={`inline-flex items-center justify-center gap-2 text-sm ${className}`}>
        <span aria-hidden="true" className={`loading-spinner ${sizes[size] || sizes.md}`} />
        {label ? <span>{label}</span> : <span className="sr-only">Loading</span>}
      </span>
    );
  }

  return (
    <div role="status" aria-live="polite" className={`mis-stream-loader ${className}`}>
      <div className="mis-stream-loader-orbit" aria-hidden="true">
        <span className="mis-stream-loader-ring" />
        <span className="mis-stream-loader-dot" />
        <span className="mis-stream-loader-core" />
      </div>
      <div className="mis-stream-loader-copy">
        <strong>STREAMING REPORT VIEW</strong>
        <span>{label || "Waiting for TallyPrime response…"}</span>
        <span className="mis-stream-loader-track" aria-hidden="true"><i /></span>
      </div>
    </div>
  );
}
