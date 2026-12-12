import { onRequestPost, onRequestOptions } from '../../functions/report.js';
import { adapt } from './_adapter.mjs';

export default adapt(onRequestPost, onRequestOptions);
export const config = { path: '/report' };
