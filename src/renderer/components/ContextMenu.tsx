import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { CONTEXT_MENU, CONTEXT_MENU_ITEM } from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

interface ContextMenuProps {
  x: number;
  y: number;
  isOpen: boolean;
  onClose: () => void;
  onEdit: () => void;
}

const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, isOpen, onClose, onEdit }) => {
  const { t } = useTranslation();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleEdit = () => {
    onEdit();
    onClose();
  };

  return (
    <div
      ref={menuRef}
      className={cn(CONTEXT_MENU, 'z-[2000]')}
      style={{
        position: 'fixed',
        left: `${x}px`,
        top: `${y}px`,
      }}
    >
      <button className={CONTEXT_MENU_ITEM} onClick={handleEdit}>
        ✏️ {t('common.edit')}
      </button>
    </div>
  );
};

export default ContextMenu;
