import assert from 'node:assert/strict';
import test from 'node:test';
import { isGreeting, validObjective } from './objective.ts';

test('Short and elongated greetings are handled locally in all three languages', () => {
  for (const text of ['helooo', 'heloooooooo', ' HELLO!! 👋 ', 'Hiii', 'Hello there!', 'Xin chào bạn', 'chao ban', 'Chào!', '你好呀！', '哈囉', '您好']) {
    assert.equal(isGreeting(text), true, text);
    assert.equal(validObjective(text), false, text);
  }
});

test('A greeting with an actual request keeps its full meaning and the planner length limits', () => {
  for (const text of ['Hello, compare the latest reports', 'Xin chào, hãy kiểm tra nguồn', '你好，請比較兩份報告', 'Check T2', 'Find “Hello” on page 10', 'a'.repeat(500)]) {
    assert.equal(validObjective(text), true, text);
  }
  for (const text of ['  review  ', '01747', 'a'.repeat(501)]) assert.equal(validObjective(text), false);
});
