// 수신자별 발송 권한을 원자적으로 확보한다.
// - 처음이면 PENDING으로 생성
// - FAILED이거나, PENDING인데 오래된 경우(프로세스가 발송 중 죽거나 요청이 끊긴 흔적)만 다시 가져온다
// - SENT 또는 진행 중인 PENDING이면 false → 호출자는 건너뛴다
// 동시에 여러 요청이 와도 create(유니크 키) / updateMany(조건부) 중 하나만 성공한다.
export const STALE_PENDING_MS = 10 * 60 * 1000;

type DeliveryClient = {
  notificationDelivery: {
    create(args: any): Promise<unknown>;
    updateMany(args: any): Promise<{ count: number }>;
  };
};

export async function claimDelivery(
  db: DeliveryClient,
  deliveryKey: string,
  data: { type: string; recipientId: number; recipientEmail?: string | null },
  now = new Date()
): Promise<boolean> {
  try {
    await db.notificationDelivery.create({
      data: { deliveryKey, status: 'PENDING', ...data }
    });
    return true;
  } catch (error: any) {
    if (error?.code !== 'P2002') throw error;
  }

  const { count } = await db.notificationDelivery.updateMany({
    where: {
      deliveryKey,
      OR: [
        { status: 'FAILED' },
        { status: 'PENDING', updatedAt: { lt: new Date(now.getTime() - STALE_PENDING_MS) } }
      ]
    },
    data: {
      status: 'PENDING',
      error: null,
      ...(data.recipientEmail ? { recipientEmail: data.recipientEmail } : {})
    }
  });
  return count === 1;
}
