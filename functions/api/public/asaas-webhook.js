import { toPagesFunction } from '../../_adapter.js';
import handler from '../../../api/public/asaas-webhook.js';
export const onRequest = toPagesFunction(handler);
