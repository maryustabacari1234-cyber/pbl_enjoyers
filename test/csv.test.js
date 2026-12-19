import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, decode, guessFields, toPeople } from '../shared/csv.js';

test('quotes, line breaks in cells, blank lines and separators', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\nz,\n').map(r => r.cells), [['a', 'b'], ['x, "y"', '1\n2'], ['z', '']]);
  assert.deepEqual(parseCsv('a;b\n1,5;2')[1].cells, ['1,5', '2']);
  assert.equal(parseCsv('a\n\nb')[1].line, 3);
  assert.throws(() => parseCsv('a\n"b'), /quotation/);
});
test('Excel encodings', () => {
  assert.equal(decode(new Uint8Array([0xba, 0x61])), 'şa');
  assert.equal(decode(new TextEncoder().encode('ș')), 'ș');
});
test('Romanian and English headers are recognised', () => {
  const h = ['Marca temporală', 'Nume complet', 'Email', 'Telefon', 'Vârsta', 'Disponibilitate', 'Post preferat', 'Mărime tricou', 'Observații'];
  const f = guessFields(h);
  assert.deepEqual(f, ['', 'name', 'email', 'phone', '', 'availability', 'post', '', 'notes']);
  assert.deepEqual(guessFields(['Timestamp', 'Full name', 'E-mail address', 'Phone number', 'Availability']), ['', 'name', 'email', 'phone', 'availability']);
  f[7] = 'notes';
  assert.equal(toPeople(h, [{ line: 2, cells: ['', 'A', 'a@b.c', '', '', '', '', 'M', 'hi'] }], f)[0].notes, 'Mărime tricou: M\nhi');
});
