import { onRequestPost, onRequestOptions } from '../../functions/push/subscribe.js';
import { adapt } from './_adapter.mjs';

export default adapt(onRequestPost, onRequestOptions);
export const config = { path: '/push/subscribe' };
