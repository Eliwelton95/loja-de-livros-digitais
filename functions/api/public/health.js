import handler from '../../../api/public/health.js';
import { toPagesFunction } from '../../_adapter.js';
export const onRequest = toPagesFunction(handler);
