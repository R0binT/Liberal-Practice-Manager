import React, { useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { FORM_GROUP, RICH_TEXT_CONTENT, RICH_TEXT_TOOLBAR } from '@/lib/layout-classes';
import { cn } from '@/lib/utils';

import { Button } from './Button';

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

  // Sync from parent: clear when value is empty; set initial content on mount
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === '') {
      if (el.innerHTML !== '') el.innerHTML = '';
      return;
    }
    // Only set innerHTML when it's the initial mount (empty editor) to avoid overwriting user input
    if (el.innerHTML === '' || el.textContent === '') {
      el.innerHTML = value;
    }
  }, [value]);

  const handleInput = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    onChange(el.innerHTML);
  }, [onChange]);

  const execCommand = useCallback(
    (command: string, value?: string) => {
      document.execCommand(command, false, value);
      editorRef.current?.focus();
      handleInput();
    },
    [handleInput]
  );

  const handleBold = useCallback(() => execCommand('bold'), [execCommand]);

  const editorId = id || 'rich-text-editor';
  const { t } = useTranslation();

  return (
    <div className={cn(FORM_GROUP, className)}>
      {label && <label htmlFor={editorId}>{label}</label>}
      <div className={RICH_TEXT_TOOLBAR}>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={handleBold}
          title={t('common.bold')}
          aria-label={t('common.bold')}
        >
          <strong>B</strong>
        </Button>
      </div>
      <div
        ref={editorRef}
        id={editorId}
        className={cn(RICH_TEXT_CONTENT, 'rich-text-editor-content')}
        contentEditable
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder}
        style={{ minHeight: `${rows * 1.5}rem` }}
        onInput={handleInput}
        suppressContentEditableWarning
      />
    </div>
  );
};
