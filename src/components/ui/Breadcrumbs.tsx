import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export type BreadcrumbItem = { label: string; href?: string; icon?: ReactNode };
export function Breadcrumbs({
  items,
  className = "",
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
        {items.map((item, index) => (
          <li
            key={`${item.label}-${index}`}
            // Middle crumbs hide on phones so the trail stays on one line.
            className={`items-center gap-2 ${index > 0 && index < items.length - 1 ? "hidden sm:flex" : "flex"}`}
          >
            {index > 0 && (
              <ChevronRight className="size-3.5 text-mango" strokeWidth={1.5} />
            )}
            {item.href && index !== items.length - 1 ? (
              <Link
                to={item.href}
                className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded-sm hover:text-brand"
              >
                {item.icon}
                {item.label}
              </Link>
            ) : (
              <span
                aria-current={index === items.length - 1 ? "page" : undefined}
                className="inline-flex items-center gap-1 font-medium text-ink"
              >
                {item.icon}
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
