// Keep one offline document. Data blocks are inert HTML, so opening a card
// doesn't compile all 68 exam papers or stringify the entire lexicon again.
export function inlineData(html) {
  const begin = html.indexOf('window.__LC_DATA__ = ')
  const end = html.indexOf(';\n(function(){', begin)
  const data = JSON.parse(html.slice(begin + 'window.__LC_DATA__ = '.length, end))
  const blocks = Object.entries(data).map(([name, value]) =>
    '<script type="application/json" data-file="' + name + '">' +
    JSON.stringify(value).replaceAll('<', '\\u003c') + '</script>'
  ).join('\n')
  return html.slice(0,html.lastIndexOf('<script>',begin)) + `
${blocks}
<script>
window.__LC_DATA__ = {};
const inlineFiles = new Map();
for (const block of document.querySelectorAll('script[data-file]')) {
  const name = block.dataset.file;
  inlineFiles.set(name, block);
  Object.defineProperty(window.__LC_DATA__, name, {
    enumerable: true, configurable: true,
    get() {
      const value = JSON.parse(block.textContent);
      Object.defineProperty(this, name, {value, enumerable: true, writable: true, configurable: true});
      inlineFiles.delete(name);
      return value;
    }
  });
}` + html.slice(end).replace('JSON.stringify(window.__LC_DATA__[key])',
    'inlineFiles.get(key)?.textContent ?? JSON.stringify(window.__LC_DATA__[key])')
}
