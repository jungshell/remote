const { claimDelivery, STALE_PENDING_MS } = require('../dist/utils/notificationDelivery');

// 메모리 Prisma 대역: deliveryKey 유니크 + 조건부 updateMany만 흉내낸다.
function fakeDb(rows = {}) {
  return {
    rows,
    notificationDelivery: {
      async create({ data }) {
        if (rows[data.deliveryKey]) throw Object.assign(new Error('dup'), { code: 'P2002' });
        rows[data.deliveryKey] = { ...data, updatedAt: new Date() };
      },
      async updateMany({ where, data }) {
        const row = rows[where.deliveryKey];
        const hit = row && where.OR.some((c) =>
          c.status === row.status && (!c.updatedAt || row.updatedAt < c.updatedAt.lt));
        if (!hit) return { count: 0 };
        Object.assign(row, data, { updatedAt: new Date() });
        return { count: 1 };
      },
    },
  };
}

const data = { type: 'VOTE_REMINDER', recipientId: 1, recipientEmail: 'a@x' };
const ago = (ms) => new Date(Date.now() - ms);

describe('claimDelivery', () => {
  test('처음이면 확보, 같은 키 두 번째(진행 중 PENDING)는 건너뜀', async () => {
    const db = fakeDb();
    expect(await claimDelivery(db, 'k', data)).toBe(true);
    expect(await claimDelivery(db, 'k', data)).toBe(false);
  });

  test('SENT는 절대 다시 확보하지 않음', async () => {
    const db = fakeDb({ k: { status: 'SENT', updatedAt: ago(STALE_PENDING_MS * 10) } });
    expect(await claimDelivery(db, 'k', data)).toBe(false);
  });

  test('FAILED는 재시도 대상', async () => {
    const db = fakeDb({ k: { status: 'FAILED', updatedAt: new Date() } });
    expect(await claimDelivery(db, 'k', data)).toBe(true);
    expect(db.rows.k.status).toBe('PENDING');
  });

  test('오래된 PENDING(중단된 실행)은 되찾고, 최근 PENDING은 건너뜀', async () => {
    const db = fakeDb({
      old: { status: 'PENDING', updatedAt: ago(STALE_PENDING_MS + 1000) },
      fresh: { status: 'PENDING', updatedAt: ago(1000) },
    });
    expect(await claimDelivery(db, 'old', data)).toBe(true);
    expect(await claimDelivery(db, 'fresh', data)).toBe(false);
  });

  test('P2002 이외 오류는 그대로 던짐', async () => {
    const db = fakeDb();
    db.notificationDelivery.create = async () => { throw new Error('db down'); };
    await expect(claimDelivery(db, 'k', data)).rejects.toThrow('db down');
  });
});
