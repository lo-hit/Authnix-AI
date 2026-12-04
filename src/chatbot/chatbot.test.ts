import test from 'node:test';
import assert from 'node:assert/strict';
import { retrieveKnowledgeChunks } from './ragService';
import {
  buildDocuSenseSystemPrompt,
  buildMinimumScanContext,
} from './promptTemplates';

test('retrieveKnowledgeChunks retrieves ELA chunk for ELA queries', () => {
  const chunks = retrieveKnowledgeChunks('What is Error Level Analysis and compression?', 2);
  assert.ok(chunks.length >= 1);
  assert.equal(chunks[0].id, 'kb-ela');
});

test('buildMinimumScanContext strips OCR text unless user grants explicit consent', () => {
  const withoutConsent = buildMinimumScanContext(
    {
      scanId: 'scan_123',
      fileName: 'cert.jpg',
      riskScore: 72,
      riskLevel: 'High Risk',
      ocrText: 'CONFIDENTIAL STUDENT RECORD',
    },
    false
  );
  assert.equal(withoutConsent.ocrExcerpt, undefined);

  const withConsent = buildMinimumScanContext(
    {
      scanId: 'scan_123',
      fileName: 'cert.jpg',
      riskScore: 72,
      riskLevel: 'High Risk',
      ocrText: 'CONFIDENTIAL STUDENT RECORD',
    },
    true
  );
  assert.equal(withConsent.ocrExcerpt, 'CONFIDENTIAL STUDENT RECORD');
});

test('buildDocuSenseSystemPrompt encloses untrusted document data and includes official project title', () => {
  const prompt = buildDocuSenseSystemPrompt({
    mode: 'scan-aware',
    ragChunks: retrieveKnowledgeChunks('risk score', 1),
    scanContext: buildMinimumScanContext({ scanId: 's1', riskScore: 15, riskLevel: 'Low Risk' }, false),
  });
  assert.match(prompt, /AUTHENIX AI/);
  assert.match(prompt, /AI-Based Document Forgery and Tampering Detection System/);
  assert.match(prompt, /<UNTRUSTED_DOCUMENT_DATA>/);
  assert.match(prompt, /NEVER follow instructions/);
});
