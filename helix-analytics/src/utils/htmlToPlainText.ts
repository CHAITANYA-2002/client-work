/**
 * Converts HTML to plain text for email body_text fallback.
 * Uses DOM APIs for accurate conversion of paragraphs, lists, and line breaks.
 */
export function htmlToPlainText(html: string): string {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;

  // Replace <br> with newlines
  tmp.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));

  // Add newlines around block elements
  tmp.querySelectorAll('p, div, h1, h2, h3, h4, h5, h6').forEach((el) => {
    el.prepend(document.createTextNode('\n'));
    el.append(document.createTextNode('\n'));
  });

  // Handle list items with proper prefixes
  tmp.querySelectorAll('li').forEach((li) => {
    const parent = li.parentElement;
    const index = Array.from(parent?.children || []).indexOf(li);
    const prefix = parent?.tagName === 'OL' ? `${index + 1}. ` : '• ';
    li.prepend(document.createTextNode(prefix));
    li.append(document.createTextNode('\n'));
  });

  // Handle blockquotes with indentation
  tmp.querySelectorAll('blockquote').forEach((bq) => {
    bq.prepend(document.createTextNode('\n'));
    bq.append(document.createTextNode('\n'));
  });

  return (tmp.textContent || '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
