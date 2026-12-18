import { and, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { createDb } from '../db';
import { appointments, pushSubscriptions } from '../db/schema';
import type { Env } from '../env';
import { sendPushNotification } from './push';
import { REMINDER_ELIGIBLE_STATUSES } from './reminder-status';

const HOUR_MS = 60 * 60 * 1000;
const REMINDER_WINDOW_START_MS = 23 * HOUR_MS;
const REMINDER_WINDOW_END_MS = 25 * HOUR_MS;

export interface ReminderResult {
  due: number;
  sent: number;
  failed: number;
  removed: number;
  marked: number;
  skipped: boolean;
}

export async function sendAppointmentReminders(env: Env, now = new Date()): Promise<ReminderResult> {
  const result: ReminderResult = {
    due: 0,
    sent: 0,
    failed: 0,
    removed: 0,
    marked: 0,
    skipped: false,
  };

  if (!env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY) {
    result.skipped = true;
    console.log(JSON.stringify({ message: 'reminders skipped: VAPID is not configured' }));
    return result;
  }

  const db = createDb(env.DB);
  const due = await db
    .select()
    .from(appointments)
    .where(
      and(
        gte(appointments.startAt, new Date(now.getTime() + REMINDER_WINDOW_START_MS)),
        lte(appointments.startAt, new Date(now.getTime() + REMINDER_WINDOW_END_MS)),
        isNull(appointments.reminder24hSentAt),
        inArray(appointments.status, REMINDER_ELIGIBLE_STATUSES),
      ),
    )
    .all();

  result.due = due.length;
  if (due.length === 0) return result;

  const clientIds = [...new Set(due.map((appointment) => appointment.clientId))];
  const subscriptions = await db
    .select()
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.userId, clientIds))
    .all();

  const byUser = new Map<string, typeof subscriptions>();
  for (const subscription of subscriptions) {
    const list = byUser.get(subscription.userId) ?? [];
    list.push(subscription);
    byUser.set(subscription.userId, list);
  }

  const goneIds: string[] = [];
  const cancelledIds: string[] = [];

  for (const appointment of due) {
    const userSubscriptions = byUser.get(appointment.clientId) ?? [];
    let delivered = false;
    let cleaned = false;

    for (const subscription of userSubscriptions) {
      const status = await sendPushNotification(
        env,
        {
          endpoint: subscription.endpoint,
          p256dh: subscription.p256dh,
          auth: subscription.auth,
        },
        {
          title: 'Przypomnienie o zajęciach',
          body: 'Zajęcia zaczynają się jutro. Do zobaczenia!',
          url: '/calendar',
          tag: `appointment-${appointment.id}`,
        },
      );

      if (status === 'sent') {
        delivered = true;
        result.sent += 1;
      } else if (status === 'gone') {
        goneIds.push(subscription.id);
        cleaned = true;
      } else if (status === 'failed') {
        result.failed += 1;
      }
    }

    if (delivered || cleaned || userSubscriptions.length === 0) {
      await db
        .update(appointments)
        .set({ reminder24hSentAt: now, updatedAt: now })
        .where(eq(appointments.id, appointment.id));
      result.marked += 1;
    } else {
      cancelledIds.push(appointment.id);
    }
  }

  if (goneIds.length > 0) {
    await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, goneIds));
    result.removed = goneIds.length;
  }

  console.log(
    JSON.stringify({
      message: 'reminders processed',
      due: result.due,
      sent: result.sent,
      failed: result.failed,
      removed: result.removed,
      marked: result.marked,
      retryLater: cancelledIds.length,
    }),
  );

  return result;
}
