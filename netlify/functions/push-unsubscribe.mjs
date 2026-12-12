import { onRequestPost, onRequestOptions } from '../../functions/push/unsubscribe.js';
import { adapt } from './_adapter.mjs';

export default adapt(onRequestPost, onRequestOptions);
export const config = { path: '/push/unsubscribe' };
