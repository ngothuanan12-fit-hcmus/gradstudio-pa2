// S1 for 02-catalogue.md: serviceId, the one value a visitor sends, is never part of the SQL text and never ends in 500.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { api, assertError, startServer } from './helpers.js';

const server = await startServer();
after(async () => {
  await server.close();
});

const photos = (query = '') => api(server, 'GET', `/api/photos${query}`);
const refused = async (query) => {
  const res = await photos(query);
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.deepEqual(Object.keys(res.body.error.fields), ['serviceId'], query.slice(0, 80));
};
const count = async (query) => {
  const res = await photos(query);
  assert.equal(res.status, 200, res.text);
  return res.body.length;
};

test('S1 SQL in serviceId is refused and changes nothing', async () => {
  assert.equal(await count('?serviceId=tot-nghiep'), 1);
  const sent = [
    "' OR '1'='1",
    "tot-nghiep' OR 1=1 --",
    "tot-nghiep'; DROP TABLE photos; --",
    '',
    'TOT-NGHIEP',
    'dam-cuoi',
  ];
  for (const value of sent) await refused(`?serviceId=${encodeURIComponent(value)}`);
  assert.equal(await count(), 3);
});

test('S1 a repeated, broken or huge serviceId is refused, never a server error', async () => {
  await refused('?serviceId=tot-nghiep&serviceId=tot-nghiep');
  await refused('?serviceId=%00');
  await refused('?serviceId=tot-nghiep%00');
  await refused('?serviceId=%ff');
  await refused(`?serviceId=${'a'.repeat(10000)}`);
  assert.equal(await count('?serviceId=tot-nghiep'), 1);
});
