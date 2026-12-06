import { openWisp } from './wisp-gateway.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/unkernel/wisp') return openWisp(request, env);
    if (!url.pathname.startsWith('/unkernel/runtime/')) return env.ASSETS.fetch(request);
    const runtime = await env.UNKERNEL_RUNTIME.fetch(request);
    const response = new Response(runtime.body, runtime);
    response.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  }
};
