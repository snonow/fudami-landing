// First-party door to the self-hosted Umami: the tracker and its beacon travel through this site, so the CSP stays 'self' and
// ad-blocker lists see no third-party host. UMAMI_HOST (a bare host name), UMAMI_WEBSITE_ID (a UUID) and UMAMI_RELAY_KEY (a
// secret) are set in the Pages settings, never in git. Any one unset = an empty script and a 204: nothing is loaded, nothing sent.
// The stats host refuses anything without the key, so only this door can feed it; the key is never logged or echoed back.
// s.js is a tiny bootstrap that adds Umami's tag with this site's id; u.js is Umami's own script; api/send is its beacon.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ROUTES = { 's.js': ['GET', null], 'u.js': ['GET', '/script.js'], 'api/send': ['POST', '/api/send'] };
// A query can hold tokens or searched words: only the campaign tags (utm_*) leave the browser, so sources are counted.
const UTM_ONLY = "globalThis.fdUtm=(t,p)=>{for(const k of['url','referrer']){const v=p&&p[k],i=v?v.indexOf('?'):-1;if(i>=0){const q=new URLSearchParams([...new URLSearchParams(v.slice(i+1).split('#')[0])].filter(([n])=>n.startsWith('utm_'))).toString();p[k]=v.slice(0,i)+(q?'?'+q:'')}}return p};";
const JS = { 'content-type': 'text/javascript', 'cache-control': 'public, max-age=3600' };

export async function onRequest({ request, env, params }) {
  const name = [].concat(params.path).join('/');
  const [method, path] = ROUTES[name] || [];
  if (request.method !== method) return new Response('not found', { status: 404 });
  const on = env.UMAMI_HOST && env.UMAMI_RELAY_KEY && UUID.test(env.UMAMI_WEBSITE_ID || '');
  if (!on) return method === 'GET' ? new Response('', { headers: JS }) : new Response(null, { status: 204 });
  if (Number(request.headers.get('content-length') || 0) > 8192) return new Response('too large', { status: 413 }); // a beacon is ~1 KB: the open door must not carry bulk
  if (name === 's.js') {
    return new Response(
      `(()=>{${UTM_ONLY}const s=document.createElement('script');s.defer=true;s.src='/st/u.js';` +
        `Object.assign(s.dataset,{websiteId:${JSON.stringify(env.UMAMI_WEBSITE_ID)},domains:location.hostname,` +
        `hostUrl:location.origin+'/st',doNotTrack:'true',beforeSend:'fdUtm'});document.head.appendChild(s)})()`,
      { headers: JS },
    );
  }
  // Built from scratch: no cookie, no authorization, no other client header ever reaches Umami.
  const headers = {
    'content-type': request.headers.get('content-type') || 'text/plain',
    'user-agent': request.headers.get('user-agent') || '',
    'x-relay-key': env.UMAMI_RELAY_KEY,
  };
  const visitor = request.headers.get('cf-connecting-ip'); // the visitor, not this edge: Umami's visit hash and country need it
  if (visitor) headers['x-visitor-ip'] = visitor; // Umami reads it through CLIENT_IP_HEADER; x-forwarded-for would be rewritten on the way
  const up = await fetch(`https://${env.UMAMI_HOST}${path}`, {
    method,
    headers,
    body: method === 'POST' ? request.body : undefined,
  });
  return new Response(up.body, {
    status: up.status,
    headers: { 'content-type': up.headers.get('content-type') || 'text/plain', 'cache-control': method === 'GET' ? JS['cache-control'] : 'no-store' },
  });
}
