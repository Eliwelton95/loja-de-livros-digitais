// Cloudflare Pages Function: POST /api/infinitepay/check
// Mesma lógica da Vercel (api/infinitepay/check.js), via adaptador.
import handler from '../../../api/infinitepay/check.js';
import { toPagesFunction } from '../../_adapter.js';

export const onRequest = toPagesFunction(handler);
