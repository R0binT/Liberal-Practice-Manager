import Box from '@mui/material/Box';
import FormLabel from '@mui/material/FormLabel';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import React, { useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

import { sanitizeRecipientTopInfoHtml } from '../../utils/parseRecipientTopInfoHtml';

interface RichTextEditorProps {
  id?: string;
  label?: string;
  placeholder?: string;
  value: string;
  onChange: (html: string) => void;
  rows?: number;
  className?: string;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  id,
  label,
  placeholder = '',
  value,
  onChange,
  rows = 3,
  className = '',
}) => {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (document.activeElement === el) {
      // Avoid resetting caret position while the user is typing.
      return;
    }
    const safeValue = sanitizeRecipientTopInfoHtml(value);
    if (value === '') {
      if (el.innerHTML !== '') el.innerHTML = '';
      return;
    }
    if (el.innerHTML !== safeValue) {
      el.innerHTML = safeValue;
    }
  }, [value]);

  const handleInput = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sanitizedHtml = sanitizeRecipientTopInfoHtml(el.innerHTML);
    // Do not rewrite innerHTML on each keystroke to preserve selection/caret.
    onChange(sanitizedHtml);
  }, [onChange]);

  const handleBlur = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sanitizedHtml = sanitizeRecipientTopInfoHtml(el.innerHTML);
    if (el.innerHTML !== sanitizedHtml) {
      el.innerHTML = sanitizedHtml;
    }
    onChange(sanitizedHtml);
  }, [onChange]);

  const execCommand = useCallback(
    (command: string, valueArg?: string) => {
      document.execCommand(command, false, valueArg);
      editorRef.current?.focus();
      handleInput();
    },
    [handleInput]
  );

  const handleBold = useCallback(() => execCommand('bold'), [execCommand]);

  const editorId = id || 'rich-text-editor';
  const { t } = useTranslation();

  return (
    <Stack spacing={1} className={cn(className)} sx={{ mb: 2 }}>
      {label ? (
        <FormLabel htmlFor={editorId} sx={{ fontWeight: 500, color: 'text.primary' }}>
          {label}
        </FormLabel>
      ) : null}
      <Stack
        direction="row"
        spacing={0.5}
        sx={{
          alignItems: 'center',
          borderBottom: '1px solid',
          borderColor: 'divider',
          py: 0.5,
        }}
      >
        <IconButton
          type="button"
          size="small"
          onClick={handleBold}
          title={t('common.bold')}
          aria-label={t('common.bold')}
          sx={{ borderRadius: 1 }}
        >
          <strong>B</strong>
        </IconButton>
      </Stack>
      <Box
        ref={editorRef}
        component="div"
        id={editorId}
        className="rich-text-editor-content"
        contentEditable
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder}
        onInput={handleInput}
        onBlur={handleBlur}
        suppressContentEditableWarning
        sx={{
          minHeight: `${rows * 1.5}rem`,
          width: '100%',
          overflowY: 'auto',
          borderRadius: 'var(--input-border-radius)',
          borderWidth: 'var(--input-border-width)',
          borderStyle: 'solid',
          borderColor: 'divider',
          px: 'var(--input-padding-x)',
          py: 'var(--input-padding-y)',
          fontFamily: 'var(--font-family-base)',
          fontSize: 'var(--input-font-size)',
          color: 'text.primary',
          outline: 'none',
          '&:focus': {
            borderColor: 'primary.main',
            boxShadow: 'var(--input-focus-ring)',
          },
        }}
      />
    </Stack>
  );
};
