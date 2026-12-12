import { onRequestGet, onRequestOptions } from '../../functions/push/key.js';
import { adapt } from './_adapter.mjs';

export default adapt(onRequestGet, onRequestOptions);
export const config = { path: '/push/key' };
