import { useState, useRef, useCallback } from 'react';
import { sendEmail, uploadEmailAttachment } from '../../api/email';
import EmailAddressInput from './EmailAddressInput';
import RichTextEditor from './RichTextEditor';
import type { RichTextEditorHandle } from './RichTextEditor';
import type { CrmEmailMailbox, EmailAddress, ActivityAttachment } from '../../types';
import { htmlToPlainText } from '../../utils/htmlToPlainText';

// ─── Helpers ──────────────────────────────────────────────────────

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const size = bytes / Math.pow(1024, i);
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

// ─── Component ────────────────────────────────────────────────────

interface NewEmailComposerProps {
  mailboxes: CrmEmailMailbox[];
  defaultMailboxId?: number;
  onSent: () => void;
  onCancel: () => void;
}

export default function NewEmailComposer({ mailboxes, defaultMailboxId, onSent, onCancel }: NewEmailComposerProps) {
  const [selectedMailboxId, setSelectedMailboxId] = useState<number>(defaultMailboxId || (mailboxes[0]?.id ?? 0));
  const [toAddresses, setToAddresses] = useState<EmailAddress[]>([]);
  const [ccAddresses, setCcAddresses] = useState<EmailAddress[]>([]);
  const [bccAddresses, setBccAddresses] = useState<EmailAddress[]>([]);
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [subject, setSubject] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [attachments, setAttachments] = useState<ActivityAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<RichTextEditorHandle>(null);

  const handleUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded: ActivityAttachment[] = [];
      for (let i = 0; i < files.length; i++) {
        const att = await uploadEmailAttachment(files[i]);
        uploaded.push(att);
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload attachment');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, []);

  const removeAttachment = useCallback((index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleSend = useCallback(async () => {
    if (toAddresses.length === 0 || !subject.trim()) return;
    setSending(true);
    setError(null);

    const bodyText = htmlToPlainText(bodyHtml);
    const emailHtml = bodyHtml.replace(/<p>/g, '<p style="margin:0;padding:0">');

    try {
      await sendEmail({
        mailbox_id: selectedMailboxId,
        to: toAddresses,
        cc: ccAddresses.length > 0 ? ccAddresses : undefined,
        bcc: bccAddresses.length > 0 ? bccAddresses : undefined,
        subject,
        body_html: emailHtml,
        body_text: bodyText,
        attachments: attachments.length > 0 ? attachments : undefined,
      });
      setToAddresses([]);
      setCcAddresses([]);
      setBccAddresses([]);
      setSubject('');
      setBodyHtml('');
      editorRef.current?.clearContent();
      setAttachments([]);
      onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email');
    } finally {
      setSending(false);
    }
  }, [toAddresses, ccAddresses, bccAddresses, subject, bodyHtml, attachments, selectedMailboxId, onSent]);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-6 py-3 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">New Message</h2>
        <button
          type="button"
          onClick={onCancel}
          className="p-1 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
          aria-label="Close composer"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Form */}
      <div className="flex-1 overflow-y-auto">
        <div className="px-6 py-4 space-y-3">
          {/* From */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-neutral-500 dark:text-neutral-400 flex-shrink-0 w-6 text-right">
              From
            </label>
            <select
              value={selectedMailboxId}
              onChange={(e) => setSelectedMailboxId(Number(e.target.value))}
              className="flex-1 h-8 px-3 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-shadow appearance-none cursor-pointer"
              aria-label="Select sender mailbox"
            >
              {mailboxes.map((mb) => (
                <option key={mb.id} value={mb.id}>
                  {mb.display_name} &lt;{mb.email_address}&gt;
                </option>
              ))}
            </select>
          </div>

          {/* To + CC/BCC toggle links */}
          <div className="flex items-start gap-0">
            <div className="flex-1 min-w-0">
              <EmailAddressInput
                label="To"
                addresses={toAddresses}
                onChange={setToAddresses}
                placeholder="Add recipients..."
              />
            </div>
            <div className="flex items-center gap-1.5 ml-2 pt-1.5 flex-shrink-0">
              {!showCc && (
                <button
                  type="button"
                  onClick={() => setShowCc(true)}
                  className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
                >
                  Cc
                </button>
              )}
              {!showBcc && (
                <button
                  type="button"
                  onClick={() => setShowBcc(true)}
                  className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
                >
                  Bcc
                </button>
              )}
            </div>
          </div>

          {/* CC */}
          {showCc && (
            <EmailAddressInput
              label="Cc"
              addresses={ccAddresses}
              onChange={setCcAddresses}
              placeholder="Add Cc recipients..."
            />
          )}

          {/* BCC */}
          {showBcc && (
            <EmailAddressInput
              label="Bcc"
              addresses={bccAddresses}
              onChange={setBccAddresses}
              placeholder="Add Bcc recipients..."
            />
          )}

          {/* Subject */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-neutral-500 dark:text-neutral-400 flex-shrink-0 w-6 text-right">
              Sub
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="flex-1 h-8 px-3 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-sm text-neutral-900 dark:text-neutral-100 placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-shadow"
            />
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-2.5 bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-lg text-sm text-rose-700 dark:text-rose-400 flex items-center gap-2">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {error}
            </div>
          )}

          {/* Rich Text Editor */}
          <RichTextEditor
            ref={editorRef}
            onChange={setBodyHtml}
            placeholder="Write your message..."
            minHeight="240px"
            onCmdEnter={handleSend}
          />

          {/* Attachments */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {attachments.map((att, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-full text-xs text-neutral-700 dark:text-neutral-300"
                >
                  <svg className="w-3.5 h-3.5 text-neutral-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                  </svg>
                  <span className="truncate max-w-[140px]">{att.original_name}</span>
                  <span className="text-neutral-400">({formatFileSize(att.size)})</span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(idx)}
                    className="p-0.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
                    aria-label={`Remove ${att.original_name}`}
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Actions Row */}
      <div className="px-6 py-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {/* Attach Button */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleUpload(e.target.files)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-neutral-600 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 rounded-lg transition-colors disabled:opacity-50"
          >
            {uploading ? (
              <div className="w-4 h-4 border-2 border-neutral-300 border-t-neutral-600 rounded-full animate-spin" />
            ) : (
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
            )}
            Attach
          </button>

          <span className="text-xs text-neutral-400 dark:text-neutral-500 hidden sm:inline">
            Ctrl+Enter to send
          </span>
        </div>

        <button
          type="button"
          onClick={handleSend}
          disabled={sending || toAddresses.length === 0 || !subject.trim()}
          className="inline-flex items-center gap-2 px-4 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
        >
          {sending ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 dark:border-neutral-900/30 border-t-white dark:border-t-neutral-900 rounded-full animate-spin" />
              Sending...
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
              Send
            </>
          )}
        </button>
      </div>
    </div>
  );
}
