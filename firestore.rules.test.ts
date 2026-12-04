import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf-8');

test('Firestore rules include mandatory global deny catch-all', () => {
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('Firestore rules enforce email verification and prevent self-assigned admin roles', () => {
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesContent, /incoming\(\)\.role == 'user'/);
  assert.match(rulesContent, /incoming\(\)\.role == existing\(\)\.role/);
});

test('Firestore rules enforce Master Gate and Terminal State Locking on scans and results', () => {
  assert.match(rulesContent, /existing\(\)\.status != 'completed'/);
  assert.match(rulesContent, /exists\(\/databases\/\$\(database\)\/documents\/scans\/\$\(incoming\(\)\.scanId\)\)/);
  assert.match(rulesContent, /match \/auditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
});

test('Firestore rules enforce Secure List Queries without get/exists inside allow list', () => {
  const listMatches = [...rulesContent.matchAll(/allow list:\s*([^;]+);/g)];
  assert.ok(listMatches.length >= 5, 'Expected allow list rules on collections');
  for (const m of listMatches) {
    assert.ok(!m[1].includes('get(') && !m[1].includes('exists('), `allow list must not call get() or exists(): ${m[1]}`);
  }
});
