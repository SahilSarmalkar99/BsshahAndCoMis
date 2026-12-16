import { LoaderCircle } from "lucide-react";

/** Consistent circular progress indicator for page, inline and button loading. */
export default function LoadingSpinner({ label = "Loading…", size = "md", inline = false, className = "" }) {
  const sizes = { sm: "h-4 w-4", md: "h-5 w-5", lg: "h-7 w-7", xl: "h-9 w-9" };
  return (
    <span
      role="status"
      aria-live="polite"
      className={`${inline ? "inline-flex" : "flex"} items-center justify-center gap-2 text-sm text-slate-500 ${className}`}
    >
      <LoaderCircle className={`${sizes[size] || sizes.md} shrink-0 animate-spin text-orange-500 motion-reduce:animate-none`} aria-hidden="true" />
      {label ? <span>{label}</span> : <span className="sr-only">Loading</span>}
    </span>
  );
}
