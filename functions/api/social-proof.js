import handler from '../../api/social-proof.js';
import { toPagesFunction } from '../_adapter.js';
export const onRequest = toPagesFunction(handler);
