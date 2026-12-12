import { onRequestGet, onRequestOptions } from '../../functions/devices.js';
import { adapt } from './_adapter.mjs';

export default adapt(onRequestGet, onRequestOptions);
export const config = { path: '/devices' };
