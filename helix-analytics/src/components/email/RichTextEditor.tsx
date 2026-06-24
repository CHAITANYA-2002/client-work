import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import Color from '@tiptap/extension-color';
import { TextStyle } from '@tiptap/extension-text-style';
import Placeholder from '@tiptap/extension-placeholder';
import { forwardRef, useImperativeHandle } from 'react';
import EditorToolbar from './EditorToolbar';

// ─── Types ──────────────────────────────────────────────────────

export interface RichTextEditorHandle {
  clearContent: () => void;
  getHTML: () => string;
  isEmpty: () => boolean;
}

interface RichTextEditorProps {
  content?: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  onCmdEnter?: () => void;
  className?: string;
}

// ─── Component ──────────────────────────────────────────────────

const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(
  function RichTextEditor({ content = '', onChange, placeholder, minHeight = '120px', onCmdEnter, className }, ref) {
    const editor = useEditor({
      extensions: [
        StarterKit.configure({
          heading: false,
          codeBlock: false,
          code: false,
        }),
        Underline,
        Link.configure({
          openOnClick: false,
          HTMLAttributes: {
            rel: 'noopener noreferrer',
            target: '_blank',
          },
        }),
        TextAlign.configure({
          types: ['paragraph'],
        }),
        Color,
        TextStyle,
        Placeholder.configure({
          placeholder: placeholder || 'Write your message...',
        }),
      ],
      content,
      onUpdate: ({ editor: ed }) => {
        onChange(ed.getHTML());
      },
      editorProps: {
        handleKeyDown: (_view, event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
            event.preventDefault();
            onCmdEnter?.();
            return true;
          }
          return false;
        },
        attributes: {
          class: 'outline-none',
        },
      },
    });

    useImperativeHandle(ref, () => ({
      clearContent: () => {
        editor?.commands.clearContent();
      },
      getHTML: () => {
        return editor?.getHTML() || '';
      },
      isEmpty: () => {
        return editor?.isEmpty ?? true;
      },
    }), [editor]);

    return (
      <div className={`border border-neutral-200 dark:border-neutral-700 rounded-lg overflow-hidden bg-white dark:bg-neutral-800 focus-within:ring-2 focus-within:ring-primary-400 focus-within:border-transparent transition-shadow ${className || ''}`}>
        <EditorToolbar editor={editor} />
        <div className="px-3 py-2.5 overflow-y-auto" style={{ minHeight }}>
          <EditorContent editor={editor} />
        </div>
      </div>
    );
  }
);

export default RichTextEditor;
