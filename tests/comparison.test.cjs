const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {lines} = require('../public/comparison.js');

function compare(before, after) {
  const rows = lines(before, after);
  for (const [value, skip] of [[before, 'added'], [after, 'removed']]) {
    const reconstructed = rows.filter(r => r.type !== skip).map(r => r.text).join('\n');
    assert.equal(reconstructed, value.replace(/\r\n?/g, '\n'));
  }
  return rows;
}

test('exposes Comparison in a browser script without CommonJS globals', () => {
  const source = fs.readFileSync(require.resolve('../public/comparison.js'), 'utf8');
  const context = vm.createContext({});
  vm.runInContext(source, context);
  assert.equal(vm.runInContext('typeof Comparison.lines', context), 'function');
});

test('empty revisions, new content and deleted content', () => {
  assert.deepEqual(compare('', ''), []);
  assert.deepEqual(compare('', 'first'), [{type:'added', text:'first'}]);
  assert.deepEqual(compare('last', ''), [{type:'removed', text:'last'}]);
});

test('preserves indentation, source characters, blank lines and final newlines', () => {
  const text = '## A\n\n   <test> & ✨\n';
  const rows = compare(text, text.replaceAll('\n', '\r\n'));
  assert.deepEqual(rows, text.split('\n').map(text => ({type:'same', text})));
  assert.equal(compare('one', 'one\n').at(-1).type, 'added');
});

test('aligns repeated lines and shows removed text before its replacement', () => {
  const rows = compare('A\nold\nA\nkeep\nA\nend', 'A\nnew\nA\nkeep\nA\nextra\nend');
  assert.deepEqual(rows.map(r => r.type), ['same','removed','added','same','same','same','added','same']);
  assert.deepEqual(compare('\nkeep', 'keep\n').filter(r => r.type === 'same'), [{type:'same', text:'keep'}]);
});

test('large revisions preserve both versions and the shared ends without a quadratic table', () => {
  const before = 'head\n' + 'a\n'.repeat(19995) + 'tail';
  const after = 'head\n' + 'b\n'.repeat(19995) + 'tail';
  const rows = compare(before, after);
  assert.equal(rows.length, 39992);
  assert.deepEqual(rows[0], {type:'same', text:'head'});
  assert.deepEqual(rows.at(-1), {type:'same', text:'tail'});
});
