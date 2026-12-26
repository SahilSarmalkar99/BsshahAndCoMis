export default function LoadingSpinner({ label = "Loading…", size = "md", inline = false, className = "" }) {
  const sizes = { sm: "loading-spinner-sm", md: "loading-spinner-md", lg: "loading-spinner-lg", xl: "loading-spinner-xl" };
  return (
    <span role="status" aria-live="polite" className={`${inline ? "inline-flex" : "inline-flex"} items-center justify-center gap-2 text-sm text-slate-500 ${className}`}>
      <span aria-hidden="true" className={`loading-spinner ${sizes[size] || sizes.md}`} />
      {label ? <span>{label}</span> : <span className="sr-only">Loading</span>}
    </span>
  );
}
