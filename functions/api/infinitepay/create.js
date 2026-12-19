// Cloudflare Pages Function: POST /api/infinitepay/create
// Mesma lógica da Vercel (api/infinitepay/create.js), via adaptador.
import handler from '../../../api/infinitepay/create.js';
import { toPagesFunction } from '../../_adapter.js';

export const onRequest = toPagesFunction(handler);
