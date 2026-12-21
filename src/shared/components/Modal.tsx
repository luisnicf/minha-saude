import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Controle global de pilha de overlays e bloqueio de rolagem do body
let bodyLockCount = 0;
let previousBodyOverflow = '';
let previousBodyOverscroll = '';
const activeModalStack: string[] = [];

function lockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  if (bodyLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    previousBodyOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'contain';
  }
  bodyLockCount += 1;
}

function unlockBodyScroll(): void {
  if (typeof document === 'undefined') return;
  bodyLockCount = Math.max(0, bodyLockCount - 1);
  if (bodyLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    document.body.style.overscrollBehavior = previousBodyOverscroll;
  }
}

// oxlint-disable-next-line react/only-export-components
export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [active]);
}

export type ModalLayer = 'sheet' | 'modal' | 'lock-modal';
export type ModalVariant = 'dialog' | 'sheet' | 'fullscreen';

export interface ModalProps {
  open: boolean;
  onClose?: () => void;
  /** Impede fechamento por Escape ou clique no backdrop (ex.: operação em andamento). */
  preventClose?: boolean;
  /** Permite fechar ao clicar no backdrop (padrão: true). */
  closeOnBackdropClick?: boolean;
  /** Camada de empilhamento padronizada via tokens CSS. */
  layer?: ModalLayer;
  /** Apresentação responsiva: dialog centralizado, bottom-sheet ou fullscreen. */
  variant?: ModalVariant;
  /** Classe de largura máxima ou customização extra do painel do modal. */
  panelClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  children: ReactNode;
}

const LAYER_Z_CLASS: Record<ModalLayer, string> = {
  sheet: 'z-sheet',
  modal: 'z-modal',
  'lock-modal': 'z-lock-modal',
};

export function Modal({
  open,
  onClose,
  preventClose = false,
  closeOnBackdropClick = true,
  layer = 'modal',
  variant = 'dialog',
  panelClassName = '',
  ariaLabel,
  ariaLabelledBy,
  children,
}: ModalProps) {
  const modalId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusedRef = useRef<HTMLElement | null>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;

    activeModalStack.push(modalId);
    previousFocusedRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTimer = window.setTimeout(() => {
      if (panelRef.current && !panelRef.current.contains(document.activeElement)) {
        panelRef.current.focus({ preventScroll: true });
      }
    }, 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      const topId = activeModalStack[activeModalStack.length - 1];
      if (topId !== modalId) return;
      if (preventClose || !onClose) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      const idx = activeModalStack.lastIndexOf(modalId);
      if (idx !== -1) activeModalStack.splice(idx, 1);
      previousFocusedRef.current?.focus({ preventScroll: true });
    };
  }, [open, modalId, preventClose, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const wrapperClasses =
    variant === 'sheet'
      ? 'flex items-end justify-center sm:items-center sm:p-5'
      : variant === 'fullscreen'
        ? 'flex flex-col p-3 sm:p-5'
        : 'flex items-center justify-center p-4 sm:p-5';

  const safeAreaStyle =
    variant === 'sheet'
      ? 'pt-[calc(1rem+env(safe-area-inset-top))] sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))]'
      : 'pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]';

  const defaultPanelClasses =
    variant === 'sheet'
      ? 'relative z-10 w-full max-w-lg max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top))] overflow-y-auto overscroll-contain rounded-t-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-on-surface shadow-soft-elevated outline-none sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl sm:pb-5'
      : variant === 'fullscreen'
        ? 'relative z-10 mx-auto flex h-full w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest text-on-surface shadow-soft-elevated outline-none'
        : 'relative z-10 w-full max-w-md max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 text-on-surface shadow-soft-elevated outline-none';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`fixed inset-0 isolate ${LAYER_Z_CLASS[layer]} ${wrapperClasses} ${safeAreaStyle}`}
    >
      {/* Camada independente de backdrop cobrindo 100% da viewport */}
      <div
        aria-hidden="true"
        className="ms-modal-backdrop fixed inset-0"
        onClick={() => {
          if (closeOnBackdropClick && !preventClose && onClose) {
            onClose();
          }
        }}
      />

      {/* Camada independente de conteúdo do modal */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`${defaultPanelClasses} ${panelClassName}`.trim()}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
