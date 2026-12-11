import { Copy } from "lucide-react";
import { useToast } from "@/components/ui/useToast";

/** Copies a short value to the clipboard. `label` reads in a sentence: "GCash number". */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const { showToast } = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`Copied the ${label}.`, "success");
    } catch {
      showToast(`We were unable to copy the ${label}.`, "error");
    }
  }
  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={`Copy the ${label}`}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-brand transition-colors duration-ui ease-ui hover:bg-brand-light"
    >
      <Copy className="size-4" strokeWidth={1.5} />
      Copy
    </button>
  );
}
