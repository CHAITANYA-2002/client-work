import { useState, useRef, useEffect, useCallback } from 'react';
import type { Editor } from '@tiptap/react';

interface EditorToolbarProps {
  editor: Editor | null;
}

// ─── Button class helper ────────────────────────────────────────
function btnClass(isActive: boolean): string {
  return `p-1.5 rounded-md transition-colors ${
    isActive
      ? 'bg-neutral-200 dark:bg-neutral-600 text-neutral-900 dark:text-neutral-100'
      : 'text-neutral-500 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-700 hover:text-neutral-700 dark:hover:text-neutral-200'
  }`;
}

const DIVIDER = (
  <div className="w-px h-5 bg-neutral-200 dark:bg-neutral-700 mx-0.5" />
);

// ─── Color palette ──────────────────────────────────────────────
const COLORS = [
  { name: 'Default', value: '' },
  { name: 'Red', value: '#dc2626' },
  { name: 'Orange', value: '#ea580c' },
  { name: 'Amber', value: '#d97706' },
  { name: 'Green', value: '#16a34a' },
  { name: 'Blue', value: '#2563eb' },
  { name: 'Purple', value: '#9333ea' },
  { name: 'Pink', value: '#db2777' },
  { name: 'Gray', value: '#6b7280' },
];

// ─── Component ──────────────────────────────────────────────────
export default function EditorToolbar({ editor }: EditorToolbarProps) {
  const [showColors, setShowColors] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const colorRef = useRef<HTMLDivElement>(null);
  const linkRef = useRef<HTMLDivElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (colorRef.current && !colorRef.current.contains(e.target as Node)) {
        setShowColors(false);
      }
      if (linkRef.current && !linkRef.current.contains(e.target as Node)) {
        setShowLinkInput(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Focus link input when opened
  useEffect(() => {
    if (showLinkInput && linkInputRef.current) {
      linkInputRef.current.focus();
    }
  }, [showLinkInput]);

  const handleSetColor = useCallback((color: string) => {
    if (!editor) return;
    if (!color) {
      editor.chain().focus().unsetColor().run();
    } else {
      editor.chain().focus().setColor(color).run();
    }
    setShowColors(false);
  }, [editor]);

  const handleOpenLink = useCallback(() => {
    if (!editor) return;
    const existingHref = editor.getAttributes('link').href || '';
    setLinkUrl(existingHref);
    setShowLinkInput(true);
  }, [editor]);

  const handleSetLink = useCallback(() => {
    if (!editor) return;
    if (!linkUrl.trim()) {
      editor.chain().focus().unsetLink().run();
    } else {
      let href = linkUrl.trim();
      if (!/^https?:\/\//i.test(href)) href = `https://${href}`;
      editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    }
    setShowLinkInput(false);
    setLinkUrl('');
  }, [editor, linkUrl]);

  const handleRemoveLink = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().unsetLink().run();
    setShowLinkInput(false);
    setLinkUrl('');
  }, [editor]);

  if (!editor) return null;

  const currentColor = editor.getAttributes('textStyle').color || '';

  return (
    <div className="flex items-center flex-wrap gap-0.5 px-2 py-1.5 border-b border-neutral-200 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800/50">
      {/* ── Text formatting ──────────────────────────────── */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={btnClass(editor.isActive('bold'))}
        aria-label="Bold"
        title="Bold (Ctrl+B)"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M6 4h8a4 4 0 014 4 4 4 0 01-4 4H6V4zm0 8h9a4 4 0 014 4 4 4 0 01-4 4H6v-8z" stroke="currentColor" strokeWidth="1" fill="none" />
          <path d="M8 6v4h5a2 2 0 100-4H8zm0 8v4h6a2 2 0 100-4H8z" fill="currentColor" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={btnClass(editor.isActive('italic'))}
        aria-label="Italic"
        title="Italic (Ctrl+I)"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="19" y1="4" x2="10" y2="4" /><line x1="14" y1="20" x2="5" y2="20" /><line x1="15" y1="4" x2="9" y2="20" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        className={btnClass(editor.isActive('underline'))}
        aria-label="Underline"
        title="Underline (Ctrl+U)"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 3v7a6 6 0 006 6 6 6 0 006-6V3" /><line x1="4" y1="21" x2="20" y2="21" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleStrike().run()}
        className={btnClass(editor.isActive('strike'))}
        aria-label="Strikethrough"
        title="Strikethrough"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.3 4.9c-2.3-.6-4.4-1-6.2-.5C9.7 4.7 8.2 5.6 7.5 7c-1 2 .1 3.8 1.5 4.9" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <path d="M16.5 12.5c.8.7 1.3 1.5 1.3 2.5-.2 2.3-2.1 3.7-4.5 4-1.6.2-3.5-.2-5.3-1" />
        </svg>
      </button>

      {DIVIDER}

      {/* ── Text color ───────────────────────────────────── */}
      <div ref={colorRef} className="relative">
        <button
          type="button"
          onClick={() => setShowColors(!showColors)}
          className={btnClass(!!currentColor)}
          aria-label="Text color"
          title="Text color"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 20h16" stroke={currentColor || 'currentColor'} strokeWidth="3" />
            <path d="M9.5 4h5l4.5 12h-2l-1.1-3H8.1L7 16H5L9.5 4z" />
            <path d="M9.2 11h5.6" />
          </svg>
        </button>

        {showColors && (
          <div className="absolute top-full left-0 mt-1 p-2 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg shadow-lg z-50 grid grid-cols-5 gap-1 min-w-[140px]">
            {COLORS.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => handleSetColor(c.value)}
                className={`w-6 h-6 rounded-md border transition-transform hover:scale-110 ${
                  !c.value
                    ? 'bg-neutral-100 dark:bg-neutral-700 border-neutral-300 dark:border-neutral-600 relative'
                    : 'border-transparent'
                } ${currentColor === c.value ? 'ring-2 ring-primary-400 ring-offset-1 dark:ring-offset-neutral-800' : ''}`}
                style={c.value ? { backgroundColor: c.value } : undefined}
                title={c.name}
                aria-label={`Text color: ${c.name}`}
              >
                {!c.value && (
                  <span className="absolute inset-0 flex items-center justify-center text-xs text-neutral-500 dark:text-neutral-400 font-medium">A</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {DIVIDER}

      {/* ── Lists ────────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        className={btnClass(editor.isActive('orderedList'))}
        aria-label="Numbered list"
        title="Numbered list"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="10" y1="6" x2="21" y2="6" /><line x1="10" y1="12" x2="21" y2="12" /><line x1="10" y1="18" x2="21" y2="18" />
          <text x="3" y="7" fontSize="7" fill="currentColor" stroke="none" fontFamily="sans-serif">1</text>
          <text x="3" y="13" fontSize="7" fill="currentColor" stroke="none" fontFamily="sans-serif">2</text>
          <text x="3" y="19" fontSize="7" fill="currentColor" stroke="none" fontFamily="sans-serif">3</text>
        </svg>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        className={btnClass(editor.isActive('bulletList'))}
        aria-label="Bullet list"
        title="Bullet list"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="9" y1="6" x2="20" y2="6" /><line x1="9" y1="12" x2="20" y2="12" /><line x1="9" y1="18" x2="20" y2="18" />
          <circle cx="4.5" cy="6" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="4.5" cy="12" r="1.5" fill="currentColor" stroke="none" />
          <circle cx="4.5" cy="18" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      </button>

      {DIVIDER}

      {/* ── Alignment ────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
        className={btnClass(editor.isActive({ textAlign: 'left' }))}
        aria-label="Align left"
        title="Align left"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="15" y2="12" /><line x1="3" y1="18" x2="18" y2="18" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
        className={btnClass(editor.isActive({ textAlign: 'center' }))}
        aria-label="Align center"
        title="Align center"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="3" y1="6" x2="21" y2="6" /><line x1="6" y1="12" x2="18" y2="12" /><line x1="4" y1="18" x2="20" y2="18" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().setTextAlign('right').run()}
        className={btnClass(editor.isActive({ textAlign: 'right' }))}
        aria-label="Align right"
        title="Align right"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="3" y1="6" x2="21" y2="6" /><line x1="9" y1="12" x2="21" y2="12" /><line x1="6" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      {DIVIDER}

      {/* ── Link ─────────────────────────────────────────── */}
      <div ref={linkRef} className="relative">
        <button
          type="button"
          onClick={handleOpenLink}
          className={btnClass(editor.isActive('link'))}
          aria-label="Insert link"
          title="Insert link"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" />
          </svg>
        </button>

        {showLinkInput && (
          <div className="absolute top-full left-0 mt-1 p-2 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg shadow-lg z-50 flex items-center gap-2 min-w-[280px]">
            <input
              ref={linkInputRef}
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); handleSetLink(); }
                if (e.key === 'Escape') { setShowLinkInput(false); setLinkUrl(''); }
              }}
              placeholder="https://example.com"
              className="flex-1 h-7 px-2 text-xs bg-white dark:bg-neutral-700 border border-neutral-200 dark:border-neutral-600 rounded text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-primary-400"
            />
            <button
              type="button"
              onClick={handleSetLink}
              className="h-7 px-2.5 text-xs font-medium bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors"
            >
              Set
            </button>
            {editor.isActive('link') && (
              <button
                type="button"
                onClick={handleRemoveLink}
                className="h-7 px-2 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded transition-colors"
              >
                Remove
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
