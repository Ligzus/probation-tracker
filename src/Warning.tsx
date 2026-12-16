import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useState } from "react";

type Warning = {
  title: string;
  message: string;
  returnFocus?: HTMLElement | null;
  action?: {
    label: string;
    run: () => void;
    destructive?: boolean;
  };
};

export type Warn = (warning: Warning) => () => void;

export function useWarnings() {
  const [queue, setQueue] = useState<Warning[]>([]);
  const warn = useCallback<Warn>((warning) => {
    const active = document.activeElement;
    const returnFocus =
      warning.returnFocus ?? (active instanceof HTMLElement ? active : null);
    const next = { ...warning, returnFocus };
    setQueue((items) => [...items, next]);
    return () => setQueue((items) => items.filter((item) => item !== next));
  }, []);
  const current = queue[0];
  const dismiss = () => setQueue((items) => items.slice(1));
  const dialog = current && (
    <WarningDialog warning={current} dismiss={dismiss} />
  );
  return { warn, dialog };
}

function WarningDialog({
  warning: { title, message, action, returnFocus },
  dismiss,
}: {
  warning: Warning;
  dismiss: () => void;
}) {
  return (
    <Dialog.Root open onOpenChange={dismiss}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade warning-shade" />
        <Dialog.Content
          role="alertdialog"
          className="modal warning"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (returnFocus?.isConnected)
              returnFocus.focus({ preventScroll: true });
          }}
        >
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description>{message}</Dialog.Description>
          <div className="row warning-actions">
            {action && <Dialog.Close type="button">Отмена</Dialog.Close>}
            <button
              type="button"
              className={action?.destructive ? "primary danger" : "primary"}
              onClick={() => {
                dismiss();
                action?.run();
              }}
            >
              {action?.label ?? "Понятно"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
