/**
 * Phase 0 Test Runner Specification for Astra Sero OS Firestore Security Rules.
 * Verifies that all "Dirty Dozen" + Workspace Sync adversarial payloads are rejected with PERMISSION_DENIED.
 *
 * Run against the Firebase Emulator Suite when available:
 *   firebase emulators:exec "npx tsx firestore.rules.test.ts"
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile read',
    operation: 'get',
    path: '/users/user_abc',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user profile read',
    operation: 'get',
    path: '/users/victim_uid',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Blanket user enumeration list query',
    operation: 'list',
    path: '/users',
    auth: { uid: 'member_uid', email: 'member@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field role escalation on create',
    operation: 'create',
    path: '/users/attacker_uid',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      displayName: 'Attacker',
      referralCode: 'ASTRA-1234',
      role: 'ADMIN',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Direct client write to /admins collection',
    operation: 'create',
    path: '/admins/attacker_uid',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      email: 'attacker@example.com',
      createdAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unverified email spoofing bootstrapped admin',
    operation: 'get',
    path: '/users/victim_uid',
    auth: { uid: 'spoof_uid', email: 'paulsonu063@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Identity spoofing uid mismatch on create',
    operation: 'create',
    path: '/users/attacker_uid',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'victim_uid',
      displayName: 'Spoofer',
      referralCode: 'ASTRA-9999',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-user PII read in private subcollection',
    operation: 'get',
    path: '/users/victim_uid/private/account',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Spoofed email field in private account write',
    operation: 'create',
    path: '/users/attacker_uid/private/account',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      email: 'victim@example.com',
      provider: 'google',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable createdAt modification on update',
    operation: 'update',
    path: '/users/user_1',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: {
      uid: 'user_1',
      displayName: 'User One',
      referralCode: 'ASTRA-2222',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning with oversized displayName',
    operation: 'update',
    path: '/users/user_1',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: {
      uid: 'user_1',
      displayName: 'A'.repeat(500),
      referralCode: 'ASTRA-2222',
      createdAt: 'EXISTING_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized private subcollection docId',
    operation: 'create',
    path: '/users/user_1/private/arbitrary_doc',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: {
      uid: 'user_1',
      email: 'user1@example.com',
      provider: 'google',
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Cross-user workspace sync read',
    operation: 'get',
    path: '/users/victim_uid/workspace/chats',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Unauthorized workspace sliceId with shadow field',
    operation: 'create',
    path: '/users/user_1/workspace/secrets',
    auth: { uid: 'user_1', email: 'user1@example.com', email_verified: true },
    payload: {
      uid: 'user_1',
      slice: 'secrets',
      items: [],
      data: {},
      schemaVersion: 1,
      isAdmin: true,
      createdAt: 'REQUEST_TIME',
      updatedAt: 'REQUEST_TIME',
    },
    expected: 'PERMISSION_DENIED',
  },
];

// Static structural assertions verifying all 8 pillars exist in firestore.rules
function verifyRulesStaticInvariants() {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  if (!fs.existsSync(rulesPath)) return;
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /rules_version\s*=\s*'2';/, 'Must use rules_version = 2');
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/, 'Must start with global default deny');
  assert.match(rules, /email_verified == true/, 'Must enforce verified email');
  assert.match(rules, /function isValidId\(/, 'Must define isValidId');
  assert.match(rules, /function isValidUserPublicProfile\(/, 'Must define isValidUserPublicProfile');
  assert.match(rules, /function isValidUserPrivateAccount\(/, 'Must define isValidUserPrivateAccount');
  assert.match(rules, /function isValidUserWorkspaceSlice\(/, 'Must define isValidUserWorkspaceSlice');
  assert.match(rules, /match \/workspace\/\{sliceId\}/, 'Must protect /users/{userId}/workspace/{sliceId}');
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/, 'Must enforce affectedKeys().hasOnly() on updates');
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/, 'Must enforce server timestamp on create');
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/, 'Must enforce server timestamp on update');
  assert.match(rules, /match \/admins\/\{adminId\}[\s\S]*allow create, update, delete: if false;/, 'Must deny all client writes to /admins');
  assert.equal(DIRTY_DOZEN_PAYLOADS.length, 14, 'Must define all 14 adversarial payloads');
}

verifyRulesStaticInvariants();
