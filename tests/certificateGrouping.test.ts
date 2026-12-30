import assert from 'node:assert/strict';
import test from 'node:test';
import { createWelcomeCertificates } from '../src/utils/certificates.ts';
import { certificateDisplayItems, certificateGroupKey, getCertificatePointLimit } from '../src/utils/certificateGrouping.ts';

const certificate = (points = 50000, cardId = 'card-a') => ({ ...createWelcomeCertificates({ quantity: 1, pointLimit: points, expirationDate: '2028-06-01' })[0], cardId });

test('same account and point limit group across names, origins, batches and expiration dates', () => {
  const welcome = certificate();
  const annual = { ...certificate(), name: 'Renamed annual award', requiresIssuance: true, annualCardBenefit: true, expirationDate: '2028-08-01' };
  const separatelyAdded = { ...certificate(), name: 'Another batch' };
  const groups = certificateDisplayItems([welcome, annual, separatelyAdded]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].kind, 'certificates');
  if (groups[0].kind === 'certificates') assert.deepEqual(groups[0].certificates.map(c => c.id), [welcome.id, annual.id, separatelyAdded.id]);
});

test('different card accounts and point limits remain separate even with identical names', () => {
  const one = certificate();
  const anotherAccount = { ...certificate(50000, 'card-b'), name: one.name };
  const anotherLimit = { ...certificate(35000), name: one.name };
  assert.equal(certificateDisplayItems([one, anotherAccount, anotherLimit]).length, 3);
});

test('missing point metadata stays unknown and cannot group by a display name', () => {
  const legacy = certificate();
  delete (legacy as { certificatePointLimit?: number }).certificatePointLimit;
  const before = JSON.stringify(legacy);
  assert.equal(getCertificatePointLimit(legacy), null);
  assert.equal(certificateGroupKey(legacy), null);
  assert.equal(JSON.stringify(legacy), before);
});


test('a recurring annual entitlement is not counted as an issued certificate', () => {
  const annual = { ...certificate(35000), requiresIssuance: false, annualCardBenefit: true, startsAfterFirstAnniversary: true };
  assert.equal(certificateGroupKey(annual), null);
  assert.equal(certificateDisplayItems([annual])[0].kind, 'benefit');
});
