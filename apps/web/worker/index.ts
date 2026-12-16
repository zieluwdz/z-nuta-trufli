import { createApp } from '../../api/src/app';
import type { AppEnv } from '../../api/src/env';
import { sendAppointmentReminders } from '../../api/src/services/reminders';

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(
    controller: ScheduledController,
    env: AppEnv['Bindings'],
    _ctx: ExecutionContext,
  ): Promise<void> {
    const result = await sendAppointmentReminders(env);
    console.log(
      JSON.stringify({
        message: 'scheduled reminder run',
        cron: controller.cron,
        scheduledTime: controller.scheduledTime,
        ...result,
      }),
    );
  },
};
