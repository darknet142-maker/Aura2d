import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';

interface AccessibleModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  overlayClassName?: string;
  contentClassName?: string;
  zIndex?: number;
  children: React.ReactNode;
}

/**
 * Primitive de modale WCAG 2.2 AA basée sur Radix Dialog :
 * - role="dialog" + aria-modal="true" + aria-labelledby
 * - Focus trap automatique à l'ouverture & restauration du focus à la fermeture
 * - Fermeture clavier via Escape et clic backdrop
 */
export const AccessibleModal: React.FC<AccessibleModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  overlayClassName = 'fixed inset-0 z-50 bg-[#08051B]/55 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4',
  contentClassName = 'relative z-10 w-full max-w-lg bg-white border border-[#E2E5F1] text-[#08051B] rounded-t-3xl sm:rounded-3xl shadow-[0_24px_64px_rgba(8,5,27,0.22)] max-h-[90dvh] overflow-y-auto focus:outline-none',
  zIndex = 140,
  children,
}) => {
  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay
          className={overlayClassName}
          style={{ zIndex }}
        >
          <Dialog.Content
            className={contentClassName}
            aria-describedby={description ? undefined : undefined}
          >
            <Dialog.Title className="sr-only">{title}</Dialog.Title>
            {description && <Dialog.Description className="sr-only">{description}</Dialog.Description>}
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
