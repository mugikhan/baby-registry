import type { ReactNode } from "react";

export function Placeholder({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block rounded-md border-2 border-dashed border-ocean-muted px-2 py-0.5 text-[16px] font-semibold text-ocean-muted">
      {children}
    </span>
  );
}

/** Fillable shows the value, a placeholder in preview mode, or nothing on the guest page. */
export function Fillable({
  value,
  placeholder,
  preview,
  children,
}: {
  value: string | null;
  placeholder: string;
  preview: boolean;
  children?: (value: string) => ReactNode;
}) {
  if (value) return <>{children ? children(value) : value}</>;
  return preview ? <Placeholder>{placeholder}</Placeholder> : null;
}
