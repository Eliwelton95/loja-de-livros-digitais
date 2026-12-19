// Cloudflare Pages Function: POST /api/orders/reconcile (mesma lógica da Vercel)
import handler from '../../../api/orders/reconcile.js';
import { toPagesFunction } from '../../_adapter.js';
export const onRequest = toPagesFunction(handler);
