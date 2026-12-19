// Cloudflare Pages Function: POST /api/infinitepay/webhook
// Mesma lógica da Vercel (api/infinitepay/webhook.js), via adaptador.
import handler from '../../../api/infinitepay/webhook.js';
import { toPagesFunction } from '../../_adapter.js';

export const onRequest = toPagesFunction(handler);
