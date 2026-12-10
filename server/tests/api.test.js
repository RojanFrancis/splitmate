const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');

let mongod;
const app = createApp();

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
}, 120000);

afterEach(async () => {
  await mongoose.connection.db.dropDatabase();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

async function createGroup(members = ['Asha', 'Bilal', 'Chen']) {
  const res = await request(app).post('/api/groups').send({ name: 'Flat 4B', members }).expect(201);
  const ids = Object.fromEntries(res.body.members.map((m) => [m.name, m._id]));
  return { group: res.body, ids };
}

describe('groups', () => {
  test('creates and fetches a group', async () => {
    const { group } = await createGroup();
    const res = await request(app).get(`/api/groups/${group._id}`).expect(200);
    expect(res.body.name).toBe('Flat 4B');
    expect(res.body.members).toHaveLength(3);
  });

  test('deleting a group also deletes its expenses and settlements', async () => {
    const { group, ids } = await createGroup(['Asha', 'Bilal']);
    const base = `/api/groups/${group._id}`;
    await request(app)
      .post(`${base}/expenses`)
      .send({ description: 'Rent', amount: 1000, paidBy: ids.Asha, splitAmong: [ids.Asha, ids.Bilal] })
      .expect(201);
    await request(app).post(`${base}/settlements`).send({ from: ids.Bilal, to: ids.Asha, amount: 200 }).expect(201);

    await request(app).delete(base).expect(204);
    await request(app).get(base).expect(404);
    expect(await mongoose.connection.db.collection('expenses').countDocuments()).toBe(0);
    expect(await mongoose.connection.db.collection('settlements').countDocuments()).toBe(0);
  });

  test('rejects a group with one member or duplicate names', async () => {
    const one = await request(app).post('/api/groups').send({ name: 'Solo', members: ['Asha'] }).expect(400);
    expect(one.body.error.code).toBe('VALIDATION_ERROR');
    const dup = await request(app).post('/api/groups').send({ name: 'Dup', members: ['Asha', 'asha'] }).expect(400);
    expect(dup.body.error.details[0].message).toMatch(/unique/);
  });

  test('returns 404 for an unknown group and 400 for a malformed id', async () => {
    const missing = await request(app).get(`/api/groups/${new mongoose.Types.ObjectId()}`).expect(404);
    expect(missing.body.error.code).toBe('GROUP_NOT_FOUND');
    const bad = await request(app).get('/api/groups/not-an-id').expect(400);
    expect(bad.body.error.code).toBe('INVALID_ID');
  });

  test('rejects malformed JSON with a clear error', async () => {
    const res = await request(app).post('/api/groups').set('Content-Type', 'application/json').send('{bad json').expect(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('expenses and balances', () => {
  test('main flow: add expenses, check balances, settle up, record settlement', async () => {
    const { group, ids } = await createGroup();
    const base = `/api/groups/${group._id}`;

    await request(app)
      .post(`${base}/expenses`)
      .send({ description: 'Groceries', amount: 900, paidBy: ids.Asha, splitAmong: [ids.Asha, ids.Bilal, ids.Chen] })
      .expect(201);
    await request(app)
      .post(`${base}/expenses`)
      .send({ description: 'Wi-Fi', amount: 600, paidBy: ids.Bilal, splitAmong: [ids.Bilal, ids.Chen] })
      .expect(201);

    const balances = await request(app).get(`${base}/balances`).expect(200);
    const byName = Object.fromEntries(balances.body.map((b) => [b.name, b.balancePaise]));
    // Asha paid 900, owes 300 -> +600. Bilal paid 600, owes 300 + 300 -> 0. Chen owes 300 + 300 -> -600.
    expect(byName).toEqual({ Asha: 60000, Bilal: 0, Chen: -60000 });

    const settle = await request(app).get(`${base}/settle-up`).expect(200);
    expect(settle.body).toEqual([expect.objectContaining({ fromName: 'Chen', toName: 'Asha', amountPaise: 60000 })]);

    await request(app).post(`${base}/settlements`).send({ from: ids.Chen, to: ids.Asha, amount: 600 }).expect(201);
    const after = await request(app).get(`${base}/settle-up`).expect(200);
    expect(after.body).toEqual([]);
  });

  test('stores rupees as integer paise without floating-point drift', async () => {
    const { group, ids } = await createGroup(['Asha', 'Bilal']);
    const res = await request(app)
      .post(`/api/groups/${group._id}/expenses`)
      .send({ description: 'Chai', amount: 0.3, paidBy: ids.Asha, splitAmong: [ids.Bilal] })
      .expect(201);
    expect(res.body.amountPaise).toBe(30);
  });

  test.each([
    ['negative amount', { amount: -5 }, /greater than 0/],
    ['three decimal places', { amount: 10.123 }, /2 decimal places/],
    ['amount as text', { amount: '100' }, /number/],
    ['empty description', { description: '  ' }, /Description is required/],
    ['empty split', { splitAmong: [] }, /at least one member/],
  ])('rejects an expense with %s', async (_label, override, message) => {
    const { group, ids } = await createGroup();
    const body = { description: 'Dinner', amount: 300, paidBy: ids.Asha, splitAmong: [ids.Asha, ids.Bilal], ...override };
    const res = await request(app).post(`/api/groups/${group._id}/expenses`).send(body).expect(400);
    expect(res.body.error.details.map((d) => d.message).join(' ')).toMatch(message);
  });

  test('rejects a payer from another group', async () => {
    const { group, ids } = await createGroup();
    const other = await createGroup(['Dev', 'Esha']);
    const res = await request(app)
      .post(`/api/groups/${group._id}/expenses`)
      .send({ description: 'Dinner', amount: 300, paidBy: other.ids.Dev, splitAmong: [ids.Asha] })
      .expect(400);
    expect(res.body.error.code).toBe('NOT_A_MEMBER');
  });

  test('deleting an expense updates balances', async () => {
    const { group, ids } = await createGroup(['Asha', 'Bilal']);
    const base = `/api/groups/${group._id}`;
    const exp = await request(app)
      .post(`${base}/expenses`)
      .send({ description: 'Pizza', amount: 500, paidBy: ids.Asha, splitAmong: [ids.Asha, ids.Bilal] })
      .expect(201);

    await request(app).delete(`${base}/expenses/${exp.body._id}`).expect(204);
    await request(app).delete(`${base}/expenses/${exp.body._id}`).expect(404);
    const balances = await request(app).get(`${base}/balances`).expect(200);
    expect(balances.body.every((b) => b.balancePaise === 0)).toBe(true);
  });

  test('deleting an expense keeps the settlement and recalculates balances correctly', async () => {
    const { group, ids } = await createGroup(['Asha', 'Bilal']);
    const base = `/api/groups/${group._id}`;

    // Asha pays ₹600 split equally: Asha +30000, Bilal -30000.
    const exp = await request(app)
      .post(`${base}/expenses`)
      .send({ description: 'Groceries', amount: 600, paidBy: ids.Asha, splitAmong: [ids.Asha, ids.Bilal] })
      .expect(201);

    // Bilal partially settles ₹100 of his ₹300 debt.
    await request(app)
      .post(`${base}/settlements`)
      .send({ from: ids.Bilal, to: ids.Asha, amount: 100 })
      .expect(201);

    // Confirm mid-state: Asha +20000, Bilal -20000.
    const mid = await request(app).get(`${base}/balances`).expect(200);
    const midByName = Object.fromEntries(mid.body.map((b) => [b.name, b.balancePaise]));
    expect(midByName).toEqual({ Asha: 20000, Bilal: -20000 });

    // Delete the expense. The ₹100 settlement is NOT rolled back.
    await request(app).delete(`${base}/expenses/${exp.body._id}`).expect(204);

    // Bilal paid ₹100 that is no longer owed, so he is now in credit.
    const after = await request(app).get(`${base}/balances`).expect(200);
    const afterByName = Object.fromEntries(after.body.map((b) => [b.name, b.balancePaise]));
    expect(afterByName).toEqual({ Asha: -10000, Bilal: 10000 });
  });
});

describe('settlements', () => {
  test('rejects paying more than is owed, or paying someone you do not owe', async () => {
    const { group, ids } = await createGroup(['Asha', 'Bilal']);
    const base = `/api/groups/${group._id}`;
    await request(app)
      .post(`${base}/expenses`)
      .send({ description: 'Cab', amount: 400, paidBy: ids.Asha, splitAmong: [ids.Asha, ids.Bilal] })
      .expect(201);

    const over = await request(app).post(`${base}/settlements`).send({ from: ids.Bilal, to: ids.Asha, amount: 250 }).expect(400);
    expect(over.body.error.code).toBe('OVERPAYMENT');
    const wrongWay = await request(app).post(`${base}/settlements`).send({ from: ids.Asha, to: ids.Bilal, amount: 50 }).expect(400);
    expect(wrongWay.body.error.code).toBe('NOTHING_OWED');
    const self = await request(app).post(`${base}/settlements`).send({ from: ids.Asha, to: ids.Asha, amount: 50 }).expect(400);
    expect(self.body.error.code).toBe('VALIDATION_ERROR');
  });
});
