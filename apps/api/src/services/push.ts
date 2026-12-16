import { buildPushHTTPRequest } from '@pushforge/builder';
import type { Env } from '../env';

export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  tag?: string;
}

export type PushDeliveryStatus = 'sent' | 'gone' | 'failed' | 'not-configured';

function parsePrivateJwk(raw: string): JsonWebKey | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;

  const jwk = parsed as Partial<JsonWebKey>;
  if (
    jwk.kty !== 'EC' ||
    jwk.crv !== 'P-256' ||
    typeof jwk.x !== 'string' ||
    typeof jwk.y !== 'string' ||
    typeof jwk.d !== 'string'
  ) {
    return null;
  }
  return jwk as JsonWebKey;
}

export async function sendPushNotification(
  env: Env,
  subscription: PushSubscriptionKeys,
  payload: PushPayload,
): Promise<PushDeliveryStatus> {
  if (!env.VAPID_PRIVATE_KEY) return 'not-configured';
  const privateJwk = parsePrivateJwk(env.VAPID_PRIVATE_KEY);
  if (!privateJwk) {
    console.error(JSON.stringify({ message: 'push: invalid VAPID private key' }));
    return 'failed';
  }

  const data: Record<string, string> = { title: payload.title, body: payload.body };
  if (payload.url) data.url = payload.url;
  if (payload.icon) data.icon = payload.icon;

  const options = payload.tag
    ? { ttl: 86400, urgency: 'normal' as const, topic: payload.tag }
    : { ttl: 86400, urgency: 'normal' as const };

  try {
    const request = await buildPushHTTPRequest({
      privateJWK: privateJwk,
      subscription: {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      message: {
        payload: data,
        adminContact: env.VAPID_SUBJECT ?? 'mailto:admin@example.com',
        options,
      },
    });

    const response = await fetch(request.endpoint, {
      method: 'POST',
      headers: request.headers,
      body: request.body,
    });

    if (response.ok) return 'sent';
    if (response.status === 404 || response.status === 410) return 'gone';
    console.error(
      JSON.stringify({
        message: 'push: delivery failed',
        status: response.status,
        endpointHost: new URL(subscription.endpoint).host,
      }),
    );
    return 'failed';
  } catch (error) {
    console.error(
      JSON.stringify({
        message: 'push: delivery exception',
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return 'failed';
  }
}
