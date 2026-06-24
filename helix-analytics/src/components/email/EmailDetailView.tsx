import { useState, useCallback, useEffect, useMemo } from 'react';
import DOMPurify from 'dompurify';
import type { CrmEmail } from '../../types';

// ─── Helpers ──────────────────────────────────────────────────────

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const size = bytes / Math.pow(1024, i);
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatFullDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatShortDate(dateStr: string): string {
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

function formatAddresses(addresses: { address: string; name?: string }[]): string {
  return addresses
    .map((a) => (a.name ? `${a.name} <${a.address}>` : a.address))
    .join(', ');
}

function formatAddressesRaw(addresses: { address: string; name?: string }[]): string {
  return addresses.map((a) => a.address).join(', ');
}

function CopyEmailButton({ addresses }: { addresses: { address: string; name?: string }[] }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(formatAddressesRaw(addresses));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [addresses]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center ml-1.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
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

function getFileIcon(mimeType: string): string {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.includes('pdf')) return 'pdf';
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType.includes('csv')) return 'sheet';
  if (mimeType.includes('document') || mimeType.includes('word')) return 'doc';
  if (mimeType.includes('zip') || mimeType.includes('archive') || mimeType.includes('compressed')) return 'archive';
  return 'generic';
}

function getSnippet(email: CrmEmail): string {
  if (email.snippet) return email.snippet;
  if (email.body_text) return email.body_text.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (email.body_html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = email.body_html;
    return (tmp.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  }
  return '';
}

function addSanitizeHooks() {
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
}

function sanitizeEmailHtml(html: string): string {
  let raw = html;
  const hasBlockTags = /<(p|div|br|table|ul|ol|h[1-6]|blockquote)\b/i.test(raw);
  if (!hasBlockTags) {
    raw = raw.replace(/\n/g, '<br>');
  }
  addSanitizeHooks();
  const result = DOMPurify.sanitize(raw, {
    ADD_TAGS: ['style'],
    ADD_ATTR: ['target', 'referrerpolicy', 'loading', 'rel'],
  });
  DOMPurify.removeHook('afterSanitizeAttributes');
  return result;
}

/**
 * Strip quoted content from an email HTML body.
 * Returns { main: sanitized main body, quoted: sanitized quoted portion | null }
 * Detects:
 * 1. <blockquote> elements (Pipedrive, Gmail, standard)
 * 2. <div class="gmail_quote"> (Gmail)
 * 3. <div id="appendonsend"> (Outlook)
 * 4. Text-based patterns: "On [date], [name] wrote:" / "[date], [name] <email> wrote:"
 */
function splitQuotedContent(html: string): { main: string; quoted: string | null } {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = html;

  // Strategy 1: Find blockquote elements
  const blockquotes = wrapper.querySelectorAll('blockquote');
  if (blockquotes.length > 0) {
    // Remove all blockquotes and collect them
    const quotedParts: string[] = [];
    blockquotes.forEach((bq) => {
      quotedParts.push(bq.outerHTML);
      // Also remove the "On [date] wrote:" text node before the blockquote
      const prev = bq.previousSibling;
      if (prev && prev.nodeType === Node.TEXT_NODE && /wrote:\s*$/i.test(prev.textContent || '')) {
        prev.remove();
      }
      bq.remove();
    });
    const mainHtml = wrapper.innerHTML.trim();
    const quotedHtml = quotedParts.join('');
    if (quotedHtml.trim()) {
      return { main: mainHtml, quoted: quotedHtml };
    }
  }

  // Strategy 2: Gmail quote div
  const gmailQuote = wrapper.querySelector('.gmail_quote, .gmail_extra');
  if (gmailQuote) {
    const quotedHtml = gmailQuote.outerHTML;
    gmailQuote.remove();
    return { main: wrapper.innerHTML.trim(), quoted: quotedHtml };
  }

  // Strategy 3: Outlook appendonsend
  const outlookAppend = wrapper.querySelector('#appendonsend, #divRplyFwdMsg, [name="divRplyFwdMsg"]');
  if (outlookAppend) {
    // Everything from this element onward is quoted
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

  // Strategy 4: Text-based pattern "On [date], [name] wrote:" or "[Date], [name] <email> wrote:"
  // Look through text nodes for common quote introduction patterns
  const allText = wrapper.innerHTML;
  // Match "On Mon, Jan 1, 2026 at 10:00 AM, Name <email> wrote:" or similar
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

// ─── File Icon SVG ────────────────────────────────────────────────

function FileIcon({ mimeType }: { mimeType: string }) {
  const type = getFileIcon(mimeType);

  if (type === 'image') {
    return (
      <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    );
  }

  if (type === 'pdf') {
    return (
      <svg className="w-5 h-5 text-rose-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
    );
  }

  return (
    <svg className="w-5 h-5 text-neutral-400 dark:text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
    </svg>
  );
}

// ─── Chevron Icon ─────────────────────────────────────────────────

function ChevronIcon({ expanded }: { expanded: boolean }) {
  return (
    <svg
      className={`w-4 h-4 text-neutral-400 dark:text-neutral-500 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  );
}

// ─── Thread Message (Collapsible) ─────────────────────────────────

interface ThreadMessageProps {
  email: CrmEmail;
  expanded: boolean;
  onToggle: () => void;
  isLast: boolean;
  isSingle: boolean;
  stripQuotes: boolean;
  onReply?: (email: CrmEmail) => void;
  onReplyAll?: (email: CrmEmail) => void;
}

function ThreadMessage({ email, expanded, onToggle, isLast, isSingle, stripQuotes, onReply, onReplyAll }: ThreadMessageProps) {
  const senderName = email.from_name || email.from_address;
  const snippet = useMemo(() => getSnippet(email), [email]);
  const [showQuoted, setShowQuoted] = useState(false);

  // Split and sanitize HTML, stripping quoted content for thread view
  const { mainHtml, quotedHtml } = useMemo(() => {
    if (!email.body_html) return { mainHtml: null, quotedHtml: null };

    if (!stripQuotes) {
      // Single email: render everything
      return { mainHtml: sanitizeEmailHtml(email.body_html), quotedHtml: null };
    }

    // Multi-message thread: strip quoted content
    const { main, quoted } = splitQuotedContent(email.body_html);
    return {
      mainHtml: sanitizeEmailHtml(main),
      quotedHtml: quoted ? sanitizeEmailHtml(quoted) : null,
    };
  }, [email.body_html, stripQuotes]);

  const hasAttachments = email.attachments && email.attachments.length > 0;

  return (
    <div className={`${!isLast ? 'border-b border-neutral-100 dark:border-neutral-700/50' : ''}`}>
      {/* ── Clickable Header Bar ── */}
      <button
        type="button"
        onClick={isSingle ? undefined : onToggle}
        className={`w-full text-left px-5 pt-3 pb-1.5 flex items-center gap-3 transition-colors ${
          isSingle
            ? 'cursor-default'
            : 'cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
        }`}
      >
        {/* Avatar */}
        {email.direction === 'outbound' ? (
          <img src="/favicon.svg" alt="Helix" className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
        ) : (
          <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300`}>
            {senderName.charAt(0).toUpperCase()}
          </div>
        )}

        {/* Sender + collapsed snippet */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">
              {senderName}
            </span>
            {/* Direction dot */}
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
              email.direction === 'outbound'
                ? 'bg-emerald-400'
                : 'bg-blue-400'
            }`} />
            {hasAttachments && (
              <svg className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
            )}
          </div>
          {/* Snippet — only when collapsed */}
          {!expanded && !isSingle && (
            <p className="text-xs text-neutral-400 dark:text-neutral-500 truncate mt-0.5">
              {snippet}
            </p>
          )}
        </div>

        {/* Date + Sent by */}
        <span className="flex-shrink-0 text-right">
          <span className="text-xs text-neutral-400 dark:text-neutral-500 tabular-nums whitespace-nowrap">
            {expanded ? formatFullDate(email.received_at) : formatShortDate(email.received_at)}
          </span>
          {expanded && email.direction === 'outbound' && email.sent_by_name && (
            <span className="block text-[10px] text-neutral-400 dark:text-neutral-500">
              Sent by {email.sent_by_name}
            </span>
          )}
        </span>

        {/* Per-message reply icons (inline) */}
        {(expanded || isSingle) && (onReply || onReplyAll) && (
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
            {onReplyAll && ((email.to_addresses?.length || 0) + (email.cc_addresses?.length || 0)) > 1 && (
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

        {/* Chevron (hidden for single emails) */}
        {!isSingle && (
          <span className="flex-shrink-0 ml-1">
            <ChevronIcon expanded={expanded} />
          </span>
        )}
      </button>

      {/* ── Expanded Body ── */}
      {(expanded || isSingle) && (
        <div className="overflow-hidden">
          {/* Detailed metadata */}
          <div className="px-5 pb-2">
            <div className="pl-12 text-xs text-neutral-500 dark:text-neutral-400 space-y-0.5">
              <div>
                <span className="font-medium text-neutral-600 dark:text-neutral-300">From: </span>
                {email.from_name ? `${email.from_name} <${email.from_address}>` : email.from_address}
              </div>
              <div className="flex items-center">
                <span>
                  <span className="font-medium text-neutral-600 dark:text-neutral-300">To: </span>
                  {formatAddresses(email.to_addresses)}
                </span>
                <CopyEmailButton addresses={email.to_addresses} />
              </div>
              {email.cc_addresses && email.cc_addresses.length > 0 && (
                <div className="flex items-center">
                  <span>
                    <span className="font-medium text-neutral-600 dark:text-neutral-300">Cc: </span>
                    {formatAddresses(email.cc_addresses)}
                  </span>
                  <CopyEmailButton addresses={email.cc_addresses} />
                </div>
              )}
            </div>
          </div>

          {/* Email body */}
          <div className="px-5 pb-5">
            <div className="pl-12">
              {mainHtml ? (
                <>
                  <div
                    className="email-body-content prose prose-sm dark:prose-invert max-w-none
                      prose-headings:text-neutral-900 dark:prose-headings:text-neutral-100
                      prose-p:text-neutral-700 dark:prose-p:text-neutral-300
                      prose-a:text-primary-600 dark:prose-a:text-primary-400 prose-a:no-underline hover:prose-a:underline
                      prose-img:rounded-lg prose-img:max-w-full
                      prose-blockquote:border-l-primary-300 dark:prose-blockquote:border-l-primary-700
                      prose-pre:bg-neutral-100 dark:prose-pre:bg-neutral-800
                      prose-code:text-primary-700 dark:prose-code:text-primary-300
                      text-sm leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: mainHtml }}
                  />

                  {/* Quoted content toggle */}
                  {quotedHtml && (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setShowQuoted(!showQuoted); }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                          showQuoted
                            ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/30'
                            : 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/30'
                        }`}
                      >
                        <svg className={`w-3 h-3 transition-transform duration-150 ${showQuoted ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                        {showQuoted ? 'Hide previous replies' : 'Show previous replies'}
                      </button>
                      {showQuoted && (
                        <div
                          className="mt-3 pl-3 border-l-2 border-blue-200 dark:border-blue-800
                            email-body-content prose prose-sm dark:prose-invert max-w-none
                            prose-p:text-neutral-500 dark:prose-p:text-neutral-400
                            prose-a:text-primary-500 dark:prose-a:text-primary-400
                            text-xs leading-relaxed opacity-70"
                          dangerouslySetInnerHTML={{ __html: quotedHtml }}
                        />
                      )}
                    </div>
                  )}
                </>
              ) : email.body_text ? (
                <pre className="text-sm text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap font-sans leading-relaxed">
                  {email.body_text}
                </pre>
              ) : (
                <p className="text-sm text-neutral-400 dark:text-neutral-500 italic">
                  No content available for this email.
                </p>
              )}
            </div>
          </div>

          {/* Attachments */}
          {hasAttachments && (
            <div className="px-5 pb-4">
              <div className="pl-12">
                <h4 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-2">
                  Attachments ({email.attachments!.length})
                </h4>
                <div className="flex flex-wrap gap-2">
                  {email.attachments!.map((att, idx) => (
                    <a
                      key={idx}
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-2.5 px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg hover:border-primary-300 dark:hover:border-primary-700 hover:bg-primary-50 dark:hover:bg-primary-900/20 transition-colors"
                    >
                      <FileIcon mimeType={att.mime_type} />
                      <div className="min-w-0">
                        <p className="text-sm text-neutral-700 dark:text-neutral-300 font-medium truncate max-w-[200px] group-hover:text-primary-700 dark:group-hover:text-primary-300 transition-colors">
                          {att.original_name}
                        </p>
                        <p className="text-xs text-neutral-400 dark:text-neutral-500">
                          {formatFileSize(att.size)}
                        </p>
                      </div>
                      <svg className="w-4 h-4 text-neutral-300 dark:text-neutral-600 group-hover:text-primary-500 transition-colors flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────

interface EmailDetailViewProps {
  email: CrmEmail;
  threadEmails?: CrmEmail[];
  onReply?: (email?: CrmEmail) => void;
  onReplyAll?: (email?: CrmEmail) => void;
}

export default function EmailDetailView({ email, threadEmails = [], onReply, onReplyAll }: EmailDetailViewProps) {
  const messagesToShow = threadEmails.length > 0 ? threadEmails : [email];
  const isSingle = messagesToShow.length === 1;

  // Latest email always expanded; older ones collapsed by default
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => {
    return new Set([messagesToShow[messagesToShow.length - 1].id]);
  });

  // Reset expand state when switching threads
  useEffect(() => {
    setExpandedIds(new Set([messagesToShow[messagesToShow.length - 1].id]));
  }, [email.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleExpanded = useCallback((id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const allExpanded = messagesToShow.every((m) => expandedIds.has(m.id));

  const toggleAll = useCallback(() => {
    if (allExpanded) {
      // Collapse all except latest
      setExpandedIds(new Set([messagesToShow[messagesToShow.length - 1].id]));
    } else {
      // Expand all
      setExpandedIds(new Set(messagesToShow.map((m) => m.id)));
    }
  }, [allExpanded, messagesToShow]);

  // Check if any message has multiple recipients
  const hasMultipleRecipients = messagesToShow.some((msg) => {
    const toCount = msg.to_addresses?.length || 0;
    const ccCount = msg.cc_addresses?.length || 0;
    return toCount + ccCount > 1;
  });

  return (
    <div className="flex flex-col">
      {/* ── Subject Header ── */}
      <div className="px-5 pt-5 pb-3 border-b border-neutral-100 dark:border-neutral-700/50">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 leading-snug">
              {email.subject || '(No subject)'}
            </h2>
            {!isSingle && (
              <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-1">
                {messagesToShow.length} messages in this conversation
              </p>
            )}
          </div>

          {/* Expand / Collapse All */}
          {!isSingle && (
            <button
              type="button"
              onClick={toggleAll}
              className="flex-shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700 rounded-md transition-colors"
            >
              {allExpanded ? (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 14h16M4 10h16" />
                  </svg>
                  Collapse all
                </>
              ) : (
                <>
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
                  </svg>
                  Expand all
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ── Thread Messages ── */}
      <div>
        {messagesToShow.map((msg, idx) => (
          <ThreadMessage
            key={msg.id}
            email={msg}
            expanded={isSingle || expandedIds.has(msg.id)}
            onToggle={() => toggleExpanded(msg.id)}
            isLast={idx === messagesToShow.length - 1}
            isSingle={isSingle}
            stripQuotes={!isSingle}
            onReply={onReply ? (e) => onReply(e) : undefined}
            onReplyAll={onReplyAll ? (e) => onReplyAll(e) : undefined}
          />
        ))}
      </div>

      {/* ── Reply Buttons (bottom of thread) ── */}
      {(onReply || onReplyAll) && (
        <div className="px-5 py-4 border-t border-neutral-100 dark:border-neutral-700/50 bg-neutral-50/50 dark:bg-neutral-800/50 flex items-center gap-2">
          {onReply && (
            <button
              type="button"
              onClick={() => onReply()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 rounded-lg text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
              </svg>
              Reply
            </button>
          )}
          {onReplyAll && hasMultipleRecipients && (
            <button
              type="button"
              onClick={() => onReplyAll()}
              className="inline-flex items-center gap-2 px-4 py-2 border border-neutral-300 dark:border-neutral-600 text-neutral-700 dark:text-neutral-300 rounded-lg text-sm font-medium hover:bg-neutral-100 dark:hover:bg-neutral-700 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
              </svg>
              Reply All
            </button>
          )}
        </div>
      )}
    </div>
  );
}
