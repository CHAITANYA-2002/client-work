import { useState, useMemo, useCallback } from 'react';
import DOMPurify from 'dompurify';
import type { CrmEmail } from '../../types';
import EmailComposer from './EmailComposer';

// ─── Helpers ──────────────────────────────────────────────────────

function formatDateTime(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatShortTime(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays === 0) {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (diffDays < 7) {
    return d.toLocaleDateString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getSnippet(email: CrmEmail): string {
  if (email.snippet) return email.snippet;
  if (email.body_text) return email.body_text.replace(/\s+/g, ' ').trim().slice(0, 100);
  if (email.body_html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = email.body_html;
    return (tmp.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  }
  return '';
}

function sanitizeHtml(html: string): string {
  let raw = html;
  if (!/<(p|div|br|table|ul|ol|h[1-6]|blockquote)\b/i.test(raw)) {
    raw = raw.replace(/\n/g, '<br>');
  }
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'IMG') {
      node.setAttribute('referrerpolicy', 'no-referrer');
      node.setAttribute('loading', 'lazy');
    }
    if (node.tagName === 'A') {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
  const result = DOMPurify.sanitize(raw, {
    ADD_TAGS: ['style'],
    ADD_ATTR: ['target', 'referrerpolicy', 'loading', 'rel'],
  });
  DOMPurify.removeHook('afterSanitizeAttributes');
  return result;
}

function CopyEmailButton({ addresses }: { addresses: { address: string; name?: string }[] }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(addresses.map((a) => a.address).join(', '));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [addresses]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center ml-1.5 text-neutral-400 hover:text-neutral-600 transition-colors"
      title="Copy email address"
    >
      {copied ? (
        <svg className="w-3 h-3 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      ) : (
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
        </svg>
      )}
    </button>
  );
}

/** Strip quoted content from email body in thread context */
function splitQuotedContent(html: string): { main: string; quoted: string | null } {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = html;

  // Strategy 1: blockquote elements
  const blockquotes = wrapper.querySelectorAll('blockquote');
  if (blockquotes.length > 0) {
    const quotedParts: string[] = [];
    blockquotes.forEach((bq) => {
      quotedParts.push(bq.outerHTML);
      const prev = bq.previousSibling;
      if (prev && prev.nodeType === Node.TEXT_NODE && /wrote:\s*$/i.test(prev.textContent || '')) {
        prev.remove();
      }
      bq.remove();
    });
    const mainHtml = wrapper.innerHTML.trim();
    const quotedHtml = quotedParts.join('');
    if (quotedHtml.trim()) return { main: mainHtml, quoted: quotedHtml };
  }

  // Strategy 2: Gmail quote
  const gmailQuote = wrapper.querySelector('.gmail_quote, .gmail_extra');
  if (gmailQuote) {
    const quotedHtml = gmailQuote.outerHTML;
    gmailQuote.remove();
    return { main: wrapper.innerHTML.trim(), quoted: quotedHtml };
  }

  // Strategy 3: Outlook
  const outlookAppend = wrapper.querySelector('#appendonsend, #divRplyFwdMsg, [name="divRplyFwdMsg"]');
  if (outlookAppend) {
    const quotedParts: string[] = [];
    let el: Element | null = outlookAppend;
    while (el) {
      quotedParts.push(el.outerHTML);
      const next: Element | null = el.nextElementSibling;
      el.remove();
      el = next;
    }
    return { main: wrapper.innerHTML.trim(), quoted: quotedParts.join('') };
  }

  // Strategy 4: Text patterns
  const allText = wrapper.innerHTML;
  const quotePatterns = [
    /(<br\s*\/?>|\n)\s*On .+?wrote:\s*(<br\s*\/?>|\n)/i,
    /(<br\s*\/?>|\n)\s*\w+ \d{1,2} at \d{1,2}:\d{2}\s*(AM|PM)?,\s*.+?wrote:\s*(<br\s*\/?>|\n)/i,
    /(<br\s*\/?>|\n)\s*-{3,}\s*Original Message\s*-{3,}/i,
    /(<br\s*\/?>|\n)\s*From:\s*.+?<br/i,
  ];
  for (const pattern of quotePatterns) {
    const match = allText.match(pattern);
    if (match && match.index !== undefined) {
      const mainPart = allText.slice(0, match.index).trim();
      const quotedPart = allText.slice(match.index).trim();
      if (mainPart.length > 20 && quotedPart.length > 20) {
        return { main: mainPart, quoted: quotedPart };
      }
    }
  }

  return { main: html, quoted: null };
}

// ─── Single thread message ────────────────────────────────────────

function hasMultipleRecipients(email: CrmEmail): boolean {
  const toCount = (email.to_addresses || []).length;
  const ccCount = (email.cc_addresses || []).length;
  return (toCount + ccCount) > 1;
}

interface ThreadMsgProps {
  email: CrmEmail;
  expanded: boolean;
  onToggle: () => void;
  isLast: boolean;
  stripQuotes: boolean;
  onReply?: (email: CrmEmail) => void;
  onReplyAll?: (email: CrmEmail) => void;
}

function ThreadMsg({ email, expanded, onToggle, isLast, stripQuotes, onReply, onReplyAll }: ThreadMsgProps) {
  const isOutbound = email.direction === 'outbound';
  const senderName = email.from_name || email.from_address;
  const snippet = useMemo(() => getSnippet(email), [email]);
  const [showQuoted, setShowQuoted] = useState(false);

  const { mainHtml, quotedHtml } = useMemo(() => {
    if (!email.body_html) return { mainHtml: null, quotedHtml: null };
    if (!stripQuotes) return { mainHtml: sanitizeHtml(email.body_html), quotedHtml: null };
    const { main, quoted } = splitQuotedContent(email.body_html);
    return {
      mainHtml: sanitizeHtml(main),
      quotedHtml: quoted ? sanitizeHtml(quoted) : null,
    };
  }, [email.body_html, stripQuotes]);

  return (
    <div className={`${!isLast ? 'border-b border-neutral-200' : ''} ${isOutbound ? 'bg-emerald-50/30' : 'bg-white'}`}>
      {/* ── Clickable header ── */}
      <button
        type="button"
        onClick={onToggle}
        className="w-full text-left px-4 pt-3 pb-1.5 flex items-center gap-2.5 hover:bg-neutral-100/60 transition-colors"
      >
        {/* Avatar */}
        {isOutbound ? (
          <img src="/favicon.svg" alt="Helix" className="w-7 h-7 rounded-full object-cover flex-shrink-0" />
        ) : (
          <div className="w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0 bg-blue-100 text-blue-700">
            {senderName.charAt(0).toUpperCase()}
          </div>
        )}

        {/* Sender + snippet */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-medium text-neutral-800 truncate">
              {senderName}
            </span>
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isOutbound ? 'bg-emerald-400' : 'bg-blue-400'}`} />
          </div>
          {!expanded && (
            <p className="text-xs text-neutral-400 truncate mt-0.5">{snippet}</p>
          )}
        </div>

        {/* Date */}
        <span className="text-xs text-neutral-400 flex-shrink-0 tabular-nums whitespace-nowrap">
          {expanded ? formatDateTime(email.received_at) : formatShortTime(email.received_at)}
        </span>

        {/* Per-message reply icons (inline, before chevron) */}
        {expanded && (onReply || onReplyAll) && (
          <span className="flex items-center gap-0 flex-shrink-0" onClick={(e) => e.stopPropagation()}>
            {onReply && (
              <span
                role="button"
                onClick={() => onReply(email)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                title="Reply"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
              </span>
            )}
            {onReplyAll && hasMultipleRecipients(email) && (
              <span
                role="button"
                onClick={() => onReplyAll(email)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                title="Reply All"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 10h10a8 8 0 018 8v2M7 10l6 6m-6-6l6-6" opacity="0.5" />
                </svg>
              </span>
            )}
          </span>
        )}

        {/* Chevron */}
        <svg
          className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 flex-shrink-0 ${expanded ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* ── Expanded body ── */}
      {expanded && (
        <div className="px-4 pb-4">
          <div className="pl-9">
            {/* To / CC */}
            <div className="text-xs text-neutral-500 mb-2 space-y-0.5">
              <div>
                <span className="font-medium text-neutral-600">From: </span>
                {email.from_name ? `${email.from_name} <${email.from_address}>` : email.from_address}
              </div>
              <div className="flex items-center">
                <span>
                  <span className="font-medium text-neutral-600">To: </span>
                  {(email.to_addresses || []).map((a: { address: string; name?: string }) => a.name || a.address).join(', ')}
                </span>
                {email.to_addresses && <CopyEmailButton addresses={email.to_addresses} />}
              </div>
              {email.cc_addresses && email.cc_addresses.length > 0 && (
                <div className="flex items-center">
                  <span>
                    <span className="font-medium text-neutral-600">Cc: </span>
                    {email.cc_addresses.map((a: { address: string; name?: string }) => a.name || a.address).join(', ')}
                  </span>
                  <CopyEmailButton addresses={email.cc_addresses} />
                </div>
              )}
            </div>

            {/* Body */}
            {mainHtml ? (
              <>
                <div
                  className="email-body-content prose prose-sm max-w-none text-sm leading-relaxed
                    prose-p:text-neutral-700 prose-a:text-primary-600 prose-a:no-underline hover:prose-a:underline
                    prose-img:max-w-full prose-img:rounded"
                  dangerouslySetInnerHTML={{ __html: mainHtml }}
                />
                {quotedHtml && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setShowQuoted(!showQuoted); }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border bg-blue-50 text-blue-600 border-blue-200 hover:bg-blue-100 transition-colors"
                    >
                      <svg className={`w-2.5 h-2.5 transition-transform duration-150 ${showQuoted ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                      {showQuoted ? 'Hide previous replies' : 'Show previous replies'}
                    </button>
                    {showQuoted && (
                      <div
                        className="mt-2 pl-2.5 border-l-2 border-blue-200 opacity-70
                          email-body-content prose prose-sm max-w-none text-xs leading-relaxed
                          prose-p:text-neutral-500 prose-a:text-primary-500"
                        dangerouslySetInnerHTML={{ __html: quotedHtml }}
                      />
                    )}
                  </div>
                )}
              </>
            ) : email.body_text ? (
              <pre className="text-sm text-neutral-700 whitespace-pre-wrap font-sans leading-relaxed">
                {email.body_text}
              </pre>
            ) : (
              <p className="text-sm text-neutral-400 italic">No content</p>
            )}

            {/* Attachments */}
            {email.attachments && email.attachments.length > 0 && (
              <div className="mt-3 pt-2 border-t border-neutral-100">
                <div className="flex flex-wrap gap-2">
                  {email.attachments.map((att: { url: string; original_name: string; size: number; mime_type: string }, attIdx: number) => (
                    <a
                      key={attIdx}
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-neutral-200 rounded-lg text-xs text-neutral-700 hover:border-primary-300 hover:bg-primary-50 transition-colors"
                    >
                      <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                      </svg>
                      {att.original_name}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────

interface InlineThreadViewProps {
  emails: CrmEmail[];
  mailboxId?: number;
  mailboxEmail?: string;
  onReplySent?: () => void;
}

export default function InlineThreadView({ emails, mailboxId, mailboxEmail, onReplySent }: InlineThreadViewProps) {
  const [replyingTo, setReplyingTo] = useState<CrmEmail | null>(null);
  const [isReplyAll, setIsReplyAll] = useState(false);
  // Latest email expanded by default, rest collapsed
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => {
    if (emails.length === 0) return new Set<number>();
    return new Set([emails[emails.length - 1].id]);
  });

  const toggleExpanded = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allExpanded = emails.every((e) => expandedIds.has(e.id));
  const hasMultiple = emails.length > 1;

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set([emails[emails.length - 1].id]));
    } else {
      setExpandedIds(new Set(emails.map((e) => e.id)));
    }
  };

  return (
    <div className="max-h-[600px] overflow-y-auto">
      {/* Header with expand/collapse toggle */}
      {hasMultiple && (
        <div className="flex items-center justify-between px-4 py-2 bg-neutral-100/60 border-b border-neutral-200">
          <span className="text-xs font-medium text-neutral-500">
            {emails.length} messages
          </span>
          <button
            type="button"
            onClick={toggleAll}
            className="text-xs text-neutral-500 hover:text-neutral-700 transition-colors"
          >
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        </div>
      )}

      {emails.map((threadEmail, idx) => (
        <ThreadMsg
          key={threadEmail.id || idx}
          email={threadEmail}
          expanded={expandedIds.has(threadEmail.id)}
          onToggle={() => toggleExpanded(threadEmail.id)}
          isLast={idx === emails.length - 1 && !replyingTo}
          stripQuotes={hasMultiple}
          onReply={mailboxId ? (e) => { setReplyingTo(e); setIsReplyAll(false); } : undefined}
          onReplyAll={mailboxId ? (e) => { setReplyingTo(e); setIsReplyAll(true); } : undefined}
        />
      ))}

      {/* Reply Composer */}
      {replyingTo && mailboxId && (
        <div className="border-t border-neutral-200">
          <EmailComposer
            originalEmail={replyingTo}
            mailboxId={mailboxId}
            mailboxEmail={mailboxEmail}
            replyAll={isReplyAll}
            onSent={() => { setReplyingTo(null); onReplySent?.(); }}
            onCancel={() => setReplyingTo(null)}
          />
        </div>
      )}
    </div>
  );
}
