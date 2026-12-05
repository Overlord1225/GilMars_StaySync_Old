import { useId, type ReactNode } from "react";
import { Button } from "./Button";
import { Modal } from "./Modal";

type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  consequence: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  confirmDisabled?: boolean;
  /** "danger" for actions that destroy or close something. */
  tone?: "primary" | "danger";
  children?: ReactNode;
};

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  consequence,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  loading = false,
  confirmDisabled = false,
  tone = "danger",
  children,
}: ConfirmDialogProps) {
  const consequenceId = useId();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      describedBy={consequenceId}
    >
      <div className="space-y-4">
        <p id={consequenceId} className="text-sm leading-6 text-ink">
          {consequence}
        </p>
        {children}
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            data-autofocus
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={tone}
            onClick={onConfirm}
            loading={loading}
            disabled={confirmDisabled}
            aria-describedby={consequenceId}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
