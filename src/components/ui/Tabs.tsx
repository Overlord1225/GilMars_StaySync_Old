import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type TabItem = {
  id: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
};
export function Tabs({
  items,
  defaultTab,
  value,
  onChange,
  label = "Sections",
  className = "",
}: {
  items: TabItem[];
  defaultTab?: string;
  value?: string;
  onChange?: (id: string) => void;
  /** Accessible name of the tab list; make it unique when a page has several. */
  label?: string;
  className?: string;
}) {
  const baseId = useId();
  const [internalActive, setInternalActive] = useState(
    defaultTab ?? items[0]?.id ?? "",
  );
  const active = value ?? internalActive;
  const selectTab = (id: string) => {
    if (value === undefined) setInternalActive(id);
    onChange?.(id);
  };
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const enabled = items
      .map((tab, i) => (tab.disabled ? -1 : i))
      .filter((i) => i >= 0);
    const target =
      event.key === "Home"
        ? enabled[0]
        : event.key === "End"
          ? enabled.at(-1)
          : enabled[
              (enabled.indexOf(index) +
                (event.key === "ArrowRight" ? 1 : enabled.length - 1)) %
                enabled.length
            ];
    if (target === undefined) return;
    selectTab(items[target]?.id ?? "");
    refs.current[target]?.focus();
  };
  const current = items.find((tab) => tab.id === active) ?? items[0];
  if (!current) return null;
  return (
    <div className={className}>
      <div
        role="tablist"
        className="scroll-fade-x flex gap-1 overflow-x-auto border-b border-rule"
        aria-label={label}
      >
        {items.map((tab, index) => (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[index] = node;
            }}
            id={`${baseId}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={tab.id === current.id}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={tab.id === current.id ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => selectTab(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`min-h-11 shrink-0 border-b-2 px-4 text-sm font-medium transition-colors duration-ui disabled:cursor-not-allowed disabled:opacity-50 ${tab.id === current.id ? "border-brand text-brand-dark" : "border-transparent text-ink-muted hover:border-mango hover:text-ink"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        id={`${baseId}-panel-${current.id}`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${current.id}`}
        tabIndex={0}
        className="pt-4"
      >
        {current.content}
      </div>
    </div>
  );
}
