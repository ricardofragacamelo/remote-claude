import { describe, expect, it } from 'vitest';

import { UnifiedMailBodyRenderer } from '@adapter/outbound/mail/unified-mail-body.renderer';

const renderer = new UnifiedMailBodyRenderer();

/** The body of a mail, from Markdown (plan 37, D-08, D-23). */
describe('the HTML of a mail', () => {
  it('drops raw HTML, images, styles, events, frames and unsafe links — S-118', () => {
    const { html } = renderer.render(
      [
        '<script>alert(1)</script>',
        '<img src="https://tracker.example/p.png">',
        '![logo](https://tracker.example/logo.png)',
        '<div style="color:red" onclick="steal()">styled</div>',
        '<iframe src="https://evil.example"></iframe>',
        '<form action="https://evil.example"><input name="x"></form>',
        '[click](javascript:alert(1)) [data](data:text/html,hi)',
      ].join('\n\n'),
    );

    for (const forbidden of [
      '<script',
      '<img',
      'style=',
      'onclick',
      '<iframe',
      '<form',
      'javascript:',
      'data:',
      'tracker.example',
      'evil.example',
    ]) {
      expect(html).not.toContain(forbidden);
    }
    expect(html).toContain('<a>click</a>');
  });

  it('keeps headings, lists, tables, code, quotes, rules and safe links — S-118', () => {
    const { html } = renderer.render(
      [
        '# Title',
        '- one\n- [x] done',
        '| a | b |\n|:--|--:|\n| 1 | 2 |',
        '```ts\nconst a = 1;\n```',
        '> quoted **bold** _em_ ~~gone~~ `code`',
        '---',
        '[site](https://example.com) [mail](mailto:owner@example.com) [plain](http://example.com)',
      ].join('\n\n'),
    );

    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('<input type="checkbox" checked disabled>');
    expect(html).toContain('<th align="left">a</th>');
    expect(html).toContain('<code class="language-ts">const a = 1;');
    expect(html).toContain('<blockquote>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<del>gone</del>');
    expect(html).toContain('<hr>');
    expect(html).toContain('<a href="https://example.com">site</a>');
    expect(html).toContain('<a href="mailto:owner@example.com">mail</a>');
    expect(html).toContain('<a href="http://example.com">plain</a>');
  });

  it('gives the Markdown itself as the text part — S-119', () => {
    const markdown = '# Title\n\n<b>not html</b> and *text*';
    expect(renderer.render(markdown)).toEqual({
      html: expect.stringContaining('<h1>Title</h1>') as unknown as string,
      text: markdown,
    });
  });
});
