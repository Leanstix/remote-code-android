/// <reference types="node" />
import './support/native';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { columns, Transcript } from '../src/Conversation';
import { withTables, type Table } from '../src/table';

const only = (text: string) => { const found = withTables(text).filter(part => typeof part !== 'string') as Table[]; assert.equal(found.length, 1); return found[0]; };

test('TABLE is taken out of the text around it', () => {
  const [before, table, after] = withTables('Result:\n\n| Part | Passed | Time |\n|:--|--:|:-:|\n| Web | 256 | 6m |\n| Server | 179 | 1m |\nAll good | not quite? No.') as [string, Table, string];
  assert.equal(before, 'Result:\n'); assert.deepEqual(table.head, ['Part', 'Passed', 'Time']); assert.deepEqual(table.align, ['left', 'right', 'center']);
  assert.equal(table.rows.length, 3); assert.deepEqual(table.rows[2], ['All good', 'not quite? No.', '']); assert.equal(after, '');
  assert.equal(withTables('A | B\n--|--\n1 | 2\n\nDone')[2], '\nDone', 'outer bars are optional'); assert.equal((withTables('|a|b|\n|-|-|\n|1|2|\nNote')[2]), 'Note');
});

test('TABLE cells keep escaped bars, bars in code, line breaks, gaps and anything left over', () => {
  const { rows, lines, words } = only('| Type | Use |\n|---|---|\n| `a \\| b` | x |\n| `c | d` | y |\n| one<br>two | |\n| 1 | 2 | 3 |\n| \\d+ | C:\\ |');
  assert.deepEqual(rows, [['`a | b`', 'x'], ['`c | d`', 'y'], ['one\ntwo', ''], ['1', '2 | 3'], ['\\d+', 'C:\\']]); assert.deepEqual([lines, words], [[5, 5], [4, 3]]);
});

test('TABLE is not seen where there is none', () => {
  for (const text of ['a | b\n---', 'run a | grep b\nthen c | d', '| a | b |', '| a | b |\n|---|', 'Title\n---\n| x', '', '--- | ---']) assert.deepEqual(withTables(text), [text]);
});

test('TABLE columns fit the phone when they can, and stay readable when they cannot', () => {
  const sum = (all: number[]) => all.reduce((total, one) => total + one, 0);
  const small = columns({ lines: [6, 6], words: [6, 6] }, 360, 8); assert.ok(sum(small) < 360);
  const fitted = columns({ lines: [6, 60, 60], words: [6, 9, 9] }, 420, 8); assert.ok(sum(fitted) <= 420 && sum(fitted) > 400, String(fitted)); assert.ok(fitted[1] > fitted[0]);
  const wide = columns({ lines: Array(8).fill(40), words: Array(8).fill(8) }, 360, 8); assert.ok(sum(wide) > 360); assert.ok(wide.every(width => width >= 110));
});

test('TABLE in a reply is drawn as one, beside its text and code', async () => {
  const text = 'See **this**:\n| Part | Passed |\n|---|--:|\n| `web` | 256 |\n\n```\n| not | one |\n|---|---|\n```';
  let view!: ReactTestRenderer;
  await act(async () => { view = create(React.createElement(Transcript, { relay: { ready: true, messages: [{ who: 'assistant', text }], text: '' } as any, source: { id: 'a', deviceId: 'b' } as any, composer: null })); });
  const words = view.root.findAll(node => node.type === 'Text' as any && node.props.selectable).map(node => node.findAll(() => true).flatMap(one => one.children.filter(child => typeof child === 'string')).join(''));
  assert.deepEqual(words.map(word => word.trim()), ['See :this', 'Part', 'Passed', 'web', '256', '| not | one |\n|---|---|']);
  await act(async () => { view.unmount(); });
});
