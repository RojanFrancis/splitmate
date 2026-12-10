const { splitEqually, computeBalances, minimizeSettlements } = require('../src/services/balance');

const sum = (values) => [...values].reduce((a, b) => a + b, 0);

describe('splitEqually', () => {
  test('splits evenly when the amount divides exactly', () => {
    expect([...splitEqually(900, ['a', 'b', 'c']).values()]).toEqual([300, 300, 300]);
  });

  test('gives leftover paise to the first members so shares add up exactly', () => {
    const shares = splitEqually(1000, ['a', 'b', 'c']);
    expect([...shares.values()]).toEqual([334, 333, 333]);
    expect(sum(shares.values())).toBe(1000);
  });

  test('rejects non-positive or fractional amounts and empty splits', () => {
    expect(() => splitEqually(0, ['a'])).toThrow();
    expect(() => splitEqually(10.5, ['a'])).toThrow();
    expect(() => splitEqually(100, [])).toThrow();
  });
});

describe('computeBalances', () => {
  test('payer is owed what others consumed', () => {
    const balances = computeBalances(['a', 'b', 'c'], [{ paidBy: 'a', amountPaise: 900, splitAmong: ['a', 'b', 'c'] }]);
    expect(Object.fromEntries(balances)).toEqual({ a: 600, b: -300, c: -300 });
  });

  test('balances always sum to zero, even with uneven splits', () => {
    const balances = computeBalances(
      ['a', 'b', 'c', 'd'],
      [
        { paidBy: 'a', amountPaise: 1001, splitAmong: ['a', 'b', 'c'] },
        { paidBy: 'b', amountPaise: 777, splitAmong: ['c', 'd'] },
        { paidBy: 'd', amountPaise: 5, splitAmong: ['a', 'b', 'c', 'd'] },
      ]
    );
    expect(sum(balances.values())).toBe(0);
  });

  test('a settlement reduces what is owed', () => {
    const balances = computeBalances(
      ['a', 'b'],
      [{ paidBy: 'a', amountPaise: 1000, splitAmong: ['a', 'b'] }],
      [{ from: 'b', to: 'a', amountPaise: 500 }]
    );
    expect(Object.fromEntries(balances)).toEqual({ a: 0, b: 0 });
  });

  test('throws on a member who is not in the group', () => {
    expect(() => computeBalances(['a'], [{ paidBy: 'x', amountPaise: 100, splitAmong: ['a'] }])).toThrow(/Unknown member/);
  });
});

describe('minimizeSettlements', () => {
  const applyPayments = (balances, payments) => {
    const result = new Map(balances);
    for (const p of payments) {
      result.set(p.from, result.get(p.from) + p.amountPaise);
      result.set(p.to, result.get(p.to) - p.amountPaise);
    }
    return result;
  };

  test('returns nothing when everyone is settled', () => {
    expect(minimizeSettlements(new Map([['a', 0], ['b', 0]]))).toEqual([]);
  });

  test('two people: one payment', () => {
    expect(minimizeSettlements(new Map([['a', 500], ['b', -500]]))).toEqual([{ from: 'b', to: 'a', amountPaise: 500 }]);
  });

  test('one creditor, three debtors: three payments', () => {
    const balances = new Map([['a', 900], ['b', -300], ['c', -300], ['d', -300]]);
    const payments = minimizeSettlements(balances);
    expect(payments).toHaveLength(3);
    expect(payments.every((p) => p.to === 'a')).toBe(true);
  });

  test('clears every balance and uses at most n-1 payments', () => {
    const balances = new Map([['a', 700], ['b', -200], ['c', 300], ['d', -450], ['e', -350]]);
    const payments = minimizeSettlements(balances);
    expect(payments.length).toBeLessThanOrEqual(balances.size - 1);
    expect([...applyPayments(balances, payments).values()].every((v) => v === 0)).toBe(true);
    expect(payments.every((p) => Number.isInteger(p.amountPaise) && p.amountPaise > 0)).toBe(true);
  });

  test('does not modify the input balances', () => {
    const balances = new Map([['a', 100], ['b', -100]]);
    minimizeSettlements(balances);
    expect(Object.fromEntries(balances)).toEqual({ a: 100, b: -100 });
  });
});
