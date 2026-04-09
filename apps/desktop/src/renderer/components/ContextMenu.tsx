import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import React from 'react';
import { useTranslation } from 'react-i18next';

interface ContextMenuProps {
  x: number;
  y: number;
  isOpen: boolean;
  onClose: () => void;
  onEdit: () => void;
}

const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, isOpen, onClose, onEdit }) => {
  const { t } = useTranslation();

  const handleEdit = () => {
    onEdit();
    onClose();
  };

  return (
    <Menu
      open={isOpen}
      onClose={onClose}
      anchorReference="anchorPosition"
      anchorPosition={{ top: y, left: x }}
      slotProps={{
        backdrop: {
          sx: { backgroundColor: 'transparent' },
        },
      }}
    >
      <MenuItem onClick={handleEdit}>✏️ {t('common.edit')}</MenuItem>
    </Menu>
  );
};

export default ContextMenu;
