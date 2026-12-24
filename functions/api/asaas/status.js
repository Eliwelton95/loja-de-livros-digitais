import { toPagesFunction } from '../../_adapter.js';
import handler from '../../../api/asaas/status.js';
export const onRequest = toPagesFunction(handler);
