import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareContextMessages } from '../../src/lib/server/icebreaker/context.ts';

test('uses real sender mapping, drops non-text and private data, redacts aliases, and truncates', () => {
  const messages = prepareContextMessages([
    { sender: 'b', kind: 'text', text: 'ชอบเพลงของนกฮูกสีม่วงมาก' },
    { sender: 'a', kind: 'deck', text: 'การ์ดเก่า' },
    { sender: 'a', kind: 'text', text: 'a'.repeat(340) },
    { sender: 'b', kind: 'text', text: 'ติดต่อ https://example.com' },
  ], row => row.sender === 'b' ? 'A' : row.sender === 'a' ? 'You' : undefined, ['นกฮูกสีม่วง']);

  assert.deepEqual(messages.map(message => message.from), ['A', 'You']);
  assert.equal(messages[0].text, 'ชอบเพลงของ[ชื่อ]มาก');
  assert.equal(Array.from(messages[1].text).length, 300);
});

