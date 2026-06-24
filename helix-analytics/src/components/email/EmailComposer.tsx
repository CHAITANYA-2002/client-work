import { useState, useRef, useCallback } from 'react';
import { replyToEmail, uploadEmailAttachment } from '../../api/email';
import EmailAddressInput from './EmailAddressInput';
import RichTextEditor from './RichTextEditor';
import type { RichTextEditorHandle } from './RichTextEditor';
import type { CrmEmail, ActivityAttachment, EmailAddress } from '../../types';
import { htmlToPlainText } from '../../utils/htmlToPlainText';

// ─── Helpers ──────────────────────────────────────────────────────

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const size = bytes / Math.pow(1024, i);
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function buildReferences(original: CrmEmail): string {
  const refs: string[] = [];
  if (original.references_header) {
    refs.push(original.references_header);
  }
  if (original.message_id && !refs.includes(original.message_id)) {
    refs.push(original.message_id);
  }
  return refs.join(' ');
}

function getReplyTo(original: CrmEmail, mailboxEmail?: string): EmailAddress[] {
  const myEmail = mailboxEmail?.toLowerCase();
  const senderAddr = original.from_address.toLowerCase();

  // If the email was sent by us (outbound), reply to the recipient instead
  if (myEmail && senderAddr === myEmail) {
    const recipients = original.to_addresses || [];
    // Pick the first non-self recipient
    const external = recipients.filter(a => a.address.toLowerCase() !== myEmail);
    if (external.length > 0) return external;
    // Fallback to all recipients
    if (recipients.length > 0) return recipients;
  }

  // Normal case: reply to the sender
  return [{ address: original.from_address, name: original.from_name || undefined }];
}

function getReplyAllRecipients(original: CrmEmail, mailboxEmail?: string): { to: EmailAddress[]; cc: EmailAddress[] } {
  const myEmail = mailboxEmail?.toLowerCase();
  const senderAddr = original.from_address.toLowerCase();
  const isOwnEmail = myEmail && senderAddr === myEmail;

  // To: if we sent it, reply to the recipients; otherwise reply to sender
  const to: EmailAddress[] = isOwnEmail
    ? (original.to_addresses || []).filter(a => a.address.toLowerCase() !== myEmail)
    : [{ address: original.from_address, name: original.from_name || undefined }];

  // CC: everyone else from to_addresses + cc_addresses, minus ourselves and the primary recipient(s)
  const seen = new Set<string>();
  if (myEmail) seen.add(myEmail);
  seen.add(senderAddr);
  for (const a of to) seen.add(a.address.toLowerCase());

  const cc: EmailAddress[] = [];

  for (const addr of (original.to_addresses || [])) {
    const lower = addr.address.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      cc.push(addr);
    }
  }

  for (const addr of (original.cc_addresses || [])) {
    const lower = addr.address.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      cc.push(addr);
    }
  }

  return { to, cc };
}

function getReplySubject(original: CrmEmail): string {
  const subject = original.subject || '';
  if (subject.toLowerCase().startsWith('re:')) return subject;
  return `Re: ${subject}`;
}

// ─── Component ────────────────────────────────────────────────────

interface EmailComposerProps {
  originalEmail: CrmEmail;
  mailboxId: number;
  mailboxEmail?: string;
  replyAll?: boolean;
  onSent: () => void;
  onCancel?: () => void;
}

export default function EmailComposer({ originalEmail, mailboxId, mailboxEmail, replyAll, onSent, onCancel }: EmailComposerProps) {
  const [bodyHtml, setBodyHtml] = useState('');
  const [attachments, setAttachments] = useState<ActivityAttachment[]>([]);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<RichTextEditorHandle>(null);

  const { to, cc } = replyAll
    ? getReplyAllRecipients(originalEmail, mailboxEmail)
    : { to: getReplyTo(originalEmail, mailboxEmail), cc: [] as EmailAddress[] };
  const subject = getReplySubject(originalEmail);

  const [editableCc, setEditableCc] = useState<EmailAddress[]>(cc);
  const [editableBcc, setEditableBcc] = useState<EmailAddress[]>([]);
  const [showCc, setShowCc] = useState(cc.length > 0);
  const [showBcc, setShowBcc] = useState(false);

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

  const isBodyEmpty = useCallback(() => {
    return editorRef.current?.isEmpty() ?? bodyHtml.replace(/<[^>]*>/g, '').trim().length === 0;
  }, [bodyHtml]);

  const handleSend = useCallback(async () => {
    if (isBodyEmpty()) return;
    setSending(true);
    setError(null);

    const bodyText = htmlToPlainText(bodyHtml);
    // Strip default <p> margins so email clients don't add extra line spacing
    const emailHtml = bodyHtml.replace(/<p>/g, '<p style="margin:0;padding:0">');

    try {
      await replyToEmail({
        mailbox_id: mailboxId,
        to,
        cc: editableCc.length > 0 ? editableCc : undefined,
        bcc: editableBcc.length > 0 ? editableBcc : undefined,
        subject,
        body_html: emailHtml,
        body_text: bodyText,
        in_reply_to: originalEmail.message_id,
        references: buildReferences(originalEmail),
        attachments: attachments.length > 0 ? attachments : undefined,
      });
      setBodyHtml('');
      editorRef.current?.clearContent();
      setAttachments([]);
      onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setSending(false);
    }
  }, [bodyHtml, attachments, mailboxId, to, editableCc, editableBcc, subject, originalEmail, onSent, isBodyEmpty]);

  return (
    <div className="border-t border-neutral-200 dark:border-neutral-700 bg-neutral-50/50 dark:bg-neutral-800/30">
      <div className="px-6 py-4">
        {/* Reply Header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-neutral-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
              </svg>
              <span className="text-sm font-medium text-neutral-600 dark:text-neutral-300 truncate">
                {replyAll ? 'Reply All' : 'Reply'} to {to.map((a) => a.name ? `${a.name} <${a.address}>` : a.address).join(', ')}
              </span>
            </div>
          </div>
          {/* CC/BCC toggle links */}
          <div className="flex items-center gap-1.5 ml-auto flex-shrink-0">
            {!showCc && (
              <button type="button" onClick={() => setShowCc(true)}
                className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors">
                Cc
              </button>
            )}
            {!showBcc && (
              <button type="button" onClick={() => setShowBcc(true)}
                className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors">
                Bcc
              </button>
            )}
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="p-1 ml-1.5 rounded text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
              aria-label="Cancel reply"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Editable CC/BCC fields */}
        {showCc && (
          <div className="mb-2 ml-6">
            <EmailAddressInput label="Cc" addresses={editableCc} onChange={setEditableCc} placeholder="Add Cc recipients..." />
          </div>
        )}
        {showBcc && (
          <div className="mb-2 ml-6">
            <EmailAddressInput label="Bcc" addresses={editableBcc} onChange={setEditableBcc} placeholder="Add Bcc recipients..." />
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-3 p-2.5 bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800 rounded-lg text-sm text-rose-700 dark:text-rose-400 flex items-center gap-2">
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
          placeholder="Write your reply..."
          minHeight="120px"
          onCmdEnter={handleSend}
        />

        {/* Attachments */}
        {attachments.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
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

        {/* Actions Row */}
        <div className="mt-3 flex items-center justify-between">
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
            disabled={sending || isBodyEmpty()}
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
                Send Reply
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
