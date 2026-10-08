import {
  parseRecipientTopInfoHtml,
  sanitizeRecipientTopInfoHtml,
} from '../parseRecipientTopInfoHtml';

const TEXT_NODE = 3;
const ELEMENT_NODE = 1;
const COMMENT_NODE = 8;

type MiniNode = {
  nodeType: number;
  textContent: string | null;
  tagName: string;
  childNodes: MiniNode[];
  getAttribute?: (name: string) => string | null;
  style?: { color: string };
};

type MiniDocument = { body: MiniNode | null };

let customDocument: MiniDocument | null = null;

class DOMParser {
  parseFromString(): MiniDocument {
    if (customDocument) {
      return customDocument;
    }
    return { body: null };
  }
}

const element = (
  tagName: string,
  children: MiniNode[],
  extras?: Pick<MiniNode, 'getAttribute' | 'style'>
): MiniNode => ({
  nodeType: ELEMENT_NODE,
  textContent: null,
  tagName,
  childNodes: children,
  ...extras,
});

const text = (value: string | null): MiniNode => ({
  nodeType: TEXT_NODE,
  textContent: value,
  tagName: '',
  childNodes: [],
});

describe('parseRecipientTopInfoHtml', () => {
  const previousNode = global.Node;
  const previousParser = global.DOMParser;

  beforeEach(() => {
    customDocument = null;
    const runtime = globalThis as unknown as {
      Node: { TEXT_NODE: number; ELEMENT_NODE: number };
      DOMParser: typeof DOMParser;
    };
    runtime.Node = { TEXT_NODE, ELEMENT_NODE };
    runtime.DOMParser = DOMParser;
  });

  afterEach(() => {
    if (previousNode === undefined) {
      Reflect.deleteProperty(global, 'Node');
    } else {
      global.Node = previousNode;
    }
    if (previousParser === undefined) {
      Reflect.deleteProperty(global, 'DOMParser');
    } else {
      global.DOMParser = previousParser;
    }
  });

  it('returns an empty list for blank input', () => {
    expect(parseRecipientTopInfoHtml('')).toEqual([]);
    expect(parseRecipientTopInfoHtml('   ')).toEqual([]);
    expect(parseRecipientTopInfoHtml(undefined as unknown as string)).toEqual([]);
  });

  it('returns an empty list when the document has no body', () => {
    customDocument = { body: null };
    expect(parseRecipientTopInfoHtml('<b>x</b>')).toEqual([]);
  });

  it('walks text, formatting, colors, and line breaks', () => {
    const comment: MiniNode = {
      nodeType: COMMENT_NODE,
      textContent: 'skip',
      tagName: '',
      childNodes: [],
    };
    const bold = element('b', [text('Ada'), text('')]);
    const strong = element('strong', [text(null), text('Lovelace')]);
    const hex = element('span', [text('hex')], {
      getAttribute: (name: string) => (name === 'color' ? '#Aa00ff' : null),
    });
    const rgb = element('span', [text('rgb')], {
      getAttribute: () => null,
      style: { color: 'rgb(1, 2, 255)' },
    });
    const rgbMiss = element('span', [text('bad')], {
      style: { color: 'rgba(1, 2, 3, 0.5)' },
    });
    const named = element('font', [text('named')], {
      getAttribute: () => '',
      style: { color: 'blue' },
    });
    const bare = element('span', [text('plain')]);
    const lineBreak = element('br', []);
    const paragraph = element('p', [text('para')]);
    const block = element('div', [text('block')]);
    customDocument = {
      body: element('body', [
        text('Hello '),
        bold,
        comment,
        strong,
        hex,
        rgb,
        rgbMiss,
        named,
        bare,
        lineBreak,
        text('after'),
        paragraph,
        block,
        element('br', []),
        element('div', []),
        element('p', []),
      ]),
    };
    expect(parseRecipientTopInfoHtml('<ignored>')).toEqual([
      [
        { text: 'Hello ' },
        { text: 'Ada', bold: true },
        { text: 'Lovelace', bold: true },
        { text: 'hex', color: '#Aa00ff' },
        { text: 'rgb', color: '#0102ff' },
        { text: 'bad' },
        { text: 'named', color: 'blue' },
        { text: 'plain' },
      ],
      [{ text: 'after' }],
      [{ text: 'para' }],
      [{ text: 'block' }],
    ]);
    customDocument = {
      body: element('body', [text('trailing text')]),
    };
    expect(parseRecipientTopInfoHtml('trailing')).toEqual([[{ text: 'trailing text' }]]);
  });
});

describe('sanitizeRecipientTopInfoHtml', () => {
  const previousNode = global.Node;
  const previousParser = global.DOMParser;

  beforeEach(() => {
    customDocument = null;
    const runtime = globalThis as unknown as {
      Node: { TEXT_NODE: number; ELEMENT_NODE: number };
      DOMParser: typeof DOMParser;
    };
    runtime.Node = { TEXT_NODE, ELEMENT_NODE };
    runtime.DOMParser = DOMParser;
  });

  afterEach(() => {
    if (previousNode === undefined) {
      Reflect.deleteProperty(global, 'Node');
    } else {
      global.Node = previousNode;
    }
    if (previousParser === undefined) {
      Reflect.deleteProperty(global, 'DOMParser');
    } else {
      global.DOMParser = previousParser;
    }
  });

  it('returns an empty string when parsing yields no lines', () => {
    customDocument = { body: element('body', []) };
    expect(sanitizeRecipientTopInfoHtml('   ')).toBe('');
    expect(sanitizeRecipientTopInfoHtml('<div></div>')).toBe('');
  });

  it('keeps bold text, escapes html, and preserves a trailing break', () => {
    customDocument = {
      body: element('body', [
        element('div', [text(`a&b<c>d"e'f`), element('strong', [text('bold')])]),
        element('div', [text('next')]),
      ]),
    };
    expect(sanitizeRecipientTopInfoHtml('line</div>')).toBe(
      'a&amp;b&lt;c&gt;d&quot;e&#39;f<strong>bold</strong><br />next<br />'
    );
    expect(sanitizeRecipientTopInfoHtml('line</p>')).toBe(
      'a&amp;b&lt;c&gt;d&quot;e&#39;f<strong>bold</strong><br />next<br />'
    );
    expect(sanitizeRecipientTopInfoHtml('line<br>')).toBe(
      'a&amp;b&lt;c&gt;d&quot;e&#39;f<strong>bold</strong><br />next<br />'
    );
    expect(sanitizeRecipientTopInfoHtml('<div><br></div>')).toBe(
      'a&amp;b&lt;c&gt;d&quot;e&#39;f<strong>bold</strong><br />next<br />'
    );
    expect(sanitizeRecipientTopInfoHtml('plain line')).toBe(
      'a&amp;b&lt;c&gt;d&quot;e&#39;f<strong>bold</strong><br />next'
    );
  });
});
