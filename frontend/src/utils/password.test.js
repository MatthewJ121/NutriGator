import test from 'node:test';
import assert from 'node:assert/strict';
import { passwordWarnings } from './password.js';
test('accepts seven characters meeting all rules',()=>assert.deepEqual(passwordWarnings('Abcde1!'),[]));
for(const password of ['abcdef1!','Abcdefg!','Abcdef12','Abcd 1!','Abc1!','Abcd\t1!','Abcd\n1!']) {
  test(`rejects ${JSON.stringify(password)}`,()=>assert.ok(passwordWarnings(password).length));
}
