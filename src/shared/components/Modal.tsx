import {
  useEffect,
  useId,
  useRef,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

// Controle global de pilha de overlays e bloqueio de rolagem do body
let bodyLockCount = 0;
let previousBodyOverflow = '';
let previousBodyOverscroll = '';
interface ModalEntry {
  id: string;
  container: HTMLElement;
  previousFocus: HTMLElement | null;
}
const activeModalStack: ModalEntry[] = [];
const isolationSnapshots = new Map<
  HTMLElement,
  { inert: boolean; ariaHidden: string | null }
>();

function syncModalIsolation(): void {
  if (typeof document === 'undefined') return;
  const top = activeModalStack.at(-1);
  if (!top) {
    for (const [element, snapshot] of isolationSnapshots) {
      element.inert = snapshot.inert;
      if (snapshot.ariaHidden === null) {
        element.removeAttribute('aria-hidden');
      } else {
        element.setAttribute('aria-hidden', snapshot.ariaHidden);
      }
    }
    isolationSnapshots.clear();
    return;
  }

  const modalContainers = new Set(activeModalStack.map((entry) => entry.container));
  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (!isolationSnapshots.has(child)) {
      isolationSnapshots.set(child, {
        inert: child.inert,
        ariaHidden: child.getAttribute('aria-hidden'),
      });
    }
    const isActiveDialog = child === top.container && modalContainers.has(child);
    if (isActiveDialog) {
      const snapshot = isolationSnapshots.get(child)!;
      child.inert = snapshot.inert;
      if (snapshot.ariaHidden === null) {
        child.removeAttribute('aria-hidden');
      } else {
        child.setAttribute('aria-hidden', snapshot.ariaHidden);
      }
    } else {
      child.inert = true;
      child.setAttribute('aria-hidden', 'true');
    }
  }
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter(
    (element) =>
      !element.hidden &&
      element.getAttribute('aria-hidden') !== 'true' &&
      !element.closest('[aria-hidden="true"], [inert]') &&
      element.getClientRects().length > 0
  );
}

// oxlint-disable-next-line react/only-export-components
export function useModalFocus(
  active: boolean,
  containerRef: MutableRefObject<HTMLElement | null>,
  initialFocusRef?: MutableRefObject<HTMLElement | null>,
  onEscape?: () => void
): void {
  const id = useId();
  const onEscapeRef = useRef(onEscape);

  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    const container = containerRef.current;
    if (!active || !container) return;
    const modalContainer = container;

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const entry = { id, container: modalContainer, previousFocus };
    activeModalStack.push(entry);
    syncModalIsolation();

    const focusTimer = window.setTimeout(() => {
      const initialTarget = initialFocusRef?.current;
      const firstFocusable = getFocusableElements(modalContainer)[0];
      const preferredTarget =
        initialTarget &&
        modalContainer.contains(initialTarget) &&
        !initialTarget.matches(':disabled') &&
        !initialTarget.hidden
          ? initialTarget
          : firstFocusable;
      (preferredTarget ?? modalContainer).focus({
        preventScroll: true,
      });
    }, 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (activeModalStack.at(-1)?.id !== id) return;

      if (event.key === 'Escape') {
        if (!onEscapeRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        onEscapeRef.current();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusableElements(modalContainer);
      if (focusable.length === 0) {
        event.preventDefault();
        modalContainer.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeElement = document.activeElement;
      if (
        event.shiftKey &&
        (activeElement === first || !modalContainer.contains(activeElement))
      ) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (
        !event.shiftKey &&
        (activeElement === last || !modalContainer.contains(activeElement))
      ) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      const wasTop = activeModalStack.at(-1)?.id === id;
      const index = activeModalStack.findIndex((item) => item.id === id);
      if (index !== -1) activeModalStack.splice(index, 1);
      syncModalIsolation();
      if (wasTop && previousFocus?.isConnected && !previousFocus.inert) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [active, containerRef, initialFocusRef, id]);
}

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
  const automaticTitleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useBodyScrollLock(open);
  useModalFocus(
    open,
    dialogRef,
    undefined,
    preventClose || !onClose ? undefined : onClose
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog || ariaLabel) return;
    if (ariaLabelledBy && document.getElementById(ariaLabelledBy)) return;
    const title = panelRef.current?.querySelector<HTMLElement>(
      'h1, h2, h3, h4, h5, h6, [data-modal-title]'
    );
    if (title) {
      const assignedId = !title.id;
      if (assignedId) title.id = automaticTitleId;
      dialog.setAttribute('aria-labelledby', title.id);
      return () => {
        if (assignedId) title.removeAttribute('id');
        if (dialog.getAttribute('aria-labelledby') === title.id) {
          dialog.removeAttribute('aria-labelledby');
        }
      };
    }

    dialog.removeAttribute('aria-labelledby');
    dialog.setAttribute('aria-label', 'Diálogo');
    return () => {
      if (dialog.getAttribute('aria-label') === 'Diálogo') {
        dialog.removeAttribute('aria-label');
      }
    };
  }, [open, ariaLabel, ariaLabelledBy, automaticTitleId]);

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
      ? 'relative z-10 w-full max-w-lg max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top))] overflow-y-auto overscroll-contain rounded-t-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-on-surface shadow-soft-elevated focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl sm:pb-5'
      : variant === 'fullscreen'
        ? 'relative z-10 mx-auto flex h-full w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest text-on-surface shadow-soft-elevated focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
        : 'relative z-10 w-full max-w-md max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 text-on-surface shadow-soft-elevated focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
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
