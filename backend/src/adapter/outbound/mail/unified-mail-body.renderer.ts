import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import type { Options as SanitizeSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

import type { MailBody, MailBodyRenderer } from '@application/mail';

/**
 * What the HTML of a mail may hold (plan 37, D-08): headings, paragraphs, lists, emphasis, code,
 * quotes, tables, rules and links — and nothing else. No `<img>` (a remote image is a tracker), no
 * `style`, no event attribute, no `<script>`, `<iframe>` or form; a link only `http`, `https` or
 * `mailto`. Built by narrowing the sanitiser's own default, never by widening it.
 */
export const MAIL_HTML_SCHEMA: SanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'br',
    'hr',
    'ul',
    'ol',
    'li',
    'strong',
    'em',
    'del',
    'code',
    'pre',
    'blockquote',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'input',
  ],
  attributes: {
    a: ['href'],
    // A task list's box — read-only, as GFM writes it.
    input: [['type', 'checkbox'], ['disabled', true], 'checked'],
    th: ['align'],
    td: ['align'],
    ol: ['start'],
    code: [['className', /^language-[\w-]+$/]],
  },
  protocols: { href: ['http', 'https', 'mailto'] },
  clobberPrefix: 'mail-',
  strip: ['script', 'style'],
};

/**
 * The body of a mail from Markdown (plan 37, B-06, D-23): `remark-parse` and `remark-gfm` (the same
 * GFM the web draws), `remark-rehype` **without** `allowDangerousHtml` — the raw HTML of the Markdown
 * never becomes HTML —, `rehype-sanitize` with {@link MAIL_HTML_SCHEMA}, `rehype-stringify`. On the
 * tree, with no DOM in the process. The `text/plain` part is the Markdown itself (D-08).
 */
export class UnifiedMailBodyRenderer implements MailBodyRenderer {
  private readonly processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSanitize, MAIL_HTML_SCHEMA)
    .use(rehypeStringify);

  render(markdown: string): MailBody {
    const html = String(this.processor.processSync(markdown));
    return { html, text: markdown };
  }
}
