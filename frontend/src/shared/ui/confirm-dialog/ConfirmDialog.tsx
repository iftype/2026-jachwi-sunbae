import type { ReactNode, RefObject } from 'react';
import { useEffect, useId, useRef } from 'react';

import { focusElement } from '@/shared/lib/focus/focusElement';

import { Button } from '../button/Button';

import * as styles from './ConfirmDialog.styles';

type ConfirmDialogProps = {
  isOpen: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  isConfirming: boolean;
  returnFocusRef: RefObject<HTMLElement | null>;
  onCancel: () => void;
  onConfirm: () => void;
  onAfterClose?: () => void;
  children?: ReactNode;
  tone?: 'danger' | 'primary';
};

const ConfirmDialog = ({
  isOpen,
  title,
  description,
  confirmLabel,
  isConfirming,
  returnFocusRef,
  onCancel,
  onConfirm,
  onAfterClose,
  children,
  tone = 'danger',
}: ConfirmDialogProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog === null) {
      return;
    }

    if (isOpen && !dialog.open) {
      dialog.showModal();
      focusElement(cancelButtonRef.current);
      return;
    }

    if (!isOpen && dialog.open) {
      dialog.close();
      focusElement(returnFocusRef.current);
      onAfterClose?.();
    }
  }, [isOpen, onAfterClose, returnFocusRef]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!isConfirming) onCancel();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;

        event.preventDefault();
        if (!isConfirming) onCancel();
      }}
      onClose={() => {
        if (isOpen && !isConfirming) onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <div id={descriptionId} className={styles.description}>
        {description}
      </div>
      {children}
      <div className={styles.actions}>
        <Button ref={cancelButtonRef} variant="secondary" disabled={isConfirming} onClick={onCancel}>
          취소
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'primary'}
          isLoading={isConfirming}
          loadingLabel="처리 중…"
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
};

export default ConfirmDialog;
