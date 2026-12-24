import { toPagesFunction } from '../../_adapter.js';
import handler from '../../../api/asaas/create.js';
export const onRequest = toPagesFunction(handler);
