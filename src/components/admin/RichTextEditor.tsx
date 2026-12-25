'use client';

import React, { useRef, useEffect, useState } from 'react';
import { sanitizeHtml } from '../../lib/security/sanitization.ts';

export interface RichTextEditorProps {
  id: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  hasError?: boolean;
  disabled?: boolean;
  testId?: string;
  ariaLabel?: string;
}

function isSafeInputUrl(url: string, allowMailto: boolean): boolean {
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();
  return (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    trimmed.startsWith('/') ||
    (allowMailto && lower.startsWith('mailto:'))
  );
}

/**
 * Lightweight, zero-dependency WYSIWYG Rich Text Editor for Club Officers (LBW-82).
 * Supports headings, bold, italic, underline, lists, blockquotes, links, and inline images.
 * All saved/inserted HTML is strictly sanitised server-side via allow-list sanitizeHtml().
 */
export function RichTextEditor({
  id,
  value,
  onChange,
  placeholder = 'Write your article or project description here...',
  hasError = false,
  disabled = false,
  testId,
  ariaLabel,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [showSource, setShowSource] = useState(false);

  // Sync external value changes (e.g. when edit page loads existing record) without resetting caret
  useEffect(() => {
    if (showSource || !editorRef.current) return;
    if (editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = sanitizeHtml(value);
    }
  }, [value, showSource]);

  const emitCurrentHtml = () => {
    if (!editorRef.current) return;
    onChange(editorRef.current.innerHTML);
  };

  const runCommand = (command: string, commandValue?: string) => {
    if (disabled || showSource) return;
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    emitCurrentHtml();
  };

  const handleInsertLink = () => {
    if (disabled || showSource) return;
    const rawUrl = window.prompt(
      'Enter link URL (https://..., http://..., or mailto:...):',
      'https://'
    );
    if (!rawUrl) return;
    if (!isSafeInputUrl(rawUrl, true)) {
      window.alert('Please enter a valid https://, http://, mailto:, or relative / URL.');
      return;
    }
    runCommand('createLink', rawUrl.trim());
  };

  const handleInsertImage = () => {
    if (disabled || showSource) return;
    const rawUrl = window.prompt('Enter image URL (https://... or /path):', 'https://');
    if (!rawUrl) return;
    if (!isSafeInputUrl(rawUrl, false)) {
      window.alert('Please enter a valid https://, http://, or relative / image URL.');
      return;
    }
    const altText =
      window.prompt('Enter short image description (alt text for accessibility):', '') || '';
    const safeImgHtml = sanitizeHtml(`<img src="${rawUrl.trim()}" alt="${altText.trim()}" />`);
    if (safeImgHtml) {
      runCommand('insertHTML', safeImgHtml);
    }
  };

  const toolbarBtnClass =
    'px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-amber-500 disabled:opacity-40 transition';

  return (
    <div
      className={`rounded-xl border overflow-hidden bg-white dark:bg-zinc-900 ${
        hasError
          ? 'border-red-500 ring-1 ring-red-500/40'
          : 'border-zinc-200 dark:border-zinc-700 focus-within:ring-2 focus-within:ring-amber-500'
      }`}
    >
      {/* Formatting Toolbar */}
      <div
        role="toolbar"
        aria-label="Text formatting toolbar"
        className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 px-2 py-1.5"
      >
        <button
          type="button"
          onClick={() => runCommand('formatBlock', 'P')}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Paragraph"
        >
          P
        </button>
        <button
          type="button"
          onClick={() => runCommand('formatBlock', 'H2')}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Heading 2"
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => runCommand('formatBlock', 'H3')}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Heading 3"
        >
          H3
        </button>

        <span className="mx-1 h-4 w-px bg-zinc-300 dark:bg-zinc-600" aria-hidden="true" />

        <button
          type="button"
          onClick={() => runCommand('bold')}
          disabled={disabled || showSource}
          className={`${toolbarBtnClass} font-extrabold`}
          title="Bold"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => runCommand('italic')}
          disabled={disabled || showSource}
          className={`${toolbarBtnClass} italic`}
          title="Italic"
        >
          I
        </button>
        <button
          type="button"
          onClick={() => runCommand('underline')}
          disabled={disabled || showSource}
          className={`${toolbarBtnClass} underline`}
          title="Underline"
        >
          U
        </button>

        <span className="mx-1 h-4 w-px bg-zinc-300 dark:bg-zinc-600" aria-hidden="true" />

        <button
          type="button"
          onClick={() => runCommand('insertUnorderedList')}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Bullet list"
        >
          • List
        </button>
        <button
          type="button"
          onClick={() => runCommand('insertOrderedList')}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Numbered list"
        >
          1. List
        </button>
        <button
          type="button"
          onClick={() => runCommand('formatBlock', 'BLOCKQUOTE')}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Quote"
        >
          &ldquo; Quote
        </button>

        <span className="mx-1 h-4 w-px bg-zinc-300 dark:bg-zinc-600" aria-hidden="true" />

        <button
          type="button"
          onClick={handleInsertLink}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Insert link"
        >
          Link
        </button>
        <button
          type="button"
          onClick={handleInsertImage}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Insert inline image"
        >
          Image
        </button>
        <button
          type="button"
          onClick={() => runCommand('removeFormat')}
          disabled={disabled || showSource}
          className={toolbarBtnClass}
          title="Clear formatting"
        >
          Clear
        </button>

        <button
          type="button"
          onClick={() => setShowSource((prev) => !prev)}
          disabled={disabled}
          className={`${toolbarBtnClass} ml-auto`}
          title={showSource ? 'Switch to Visual editor' : 'View/edit HTML source'}
        >
          {showSource ? 'Visual' : 'HTML'}
        </button>
      </div>

      {/* Editor Surface */}
      {showSource ? (
        <textarea
          id={id}
          rows={9}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          data-testid={testId}
          aria-label={ariaLabel}
          className="w-full px-4 py-3 text-sm font-mono bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none leading-relaxed"
        />
      ) : (
        <div
          ref={editorRef}
          id={id}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emitCurrentHtml}
          onBlur={emitCurrentHtml}
          data-testid={testId}
          data-placeholder={placeholder}
          role="textbox"
          aria-multiline="true"
          aria-invalid={hasError}
          aria-label={ariaLabel}
          className="min-h-[220px] max-h-[480px] overflow-y-auto px-4 py-3 text-sm text-zinc-900 dark:text-zinc-100 leading-relaxed focus:outline-none prose prose-sm dark:prose-invert max-w-none empty:before:content-[attr(data-placeholder)] empty:before:text-zinc-400 empty:before:pointer-events-none"
        />
      )}
    </div>
  );
}
