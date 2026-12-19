// Cloudflare Pages Function: GET/POST /api/reminders/run
// Mesmo núcleo da Vercel (api/reminders/_core.js); push via WebCrypto,
// porque a biblioteca web-push do Node não roda no Workers.
import { createRemindersHandler } from '../../../api/reminders/_core.js';
import { sendWebPush } from '../../_webpush.js';
import { toPagesFunction } from '../../_adapter.js';

export const onRequest = toPagesFunction(createRemindersHandler({ sendPush: sendWebPush }));
