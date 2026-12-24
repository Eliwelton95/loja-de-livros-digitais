import { toPagesFunction } from '../../_adapter.js';
import handler from '../../../api/orders/reconcile.js';
export const onRequest = toPagesFunction(handler);
