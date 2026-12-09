export async function onRequest(context) {
  const req = context.request;
  const url = new URL(req.url);
  const pathname = url.pathname.toLowerCase();
  const userAgent = (req.headers.get('user-agent') || '').toLowerCase();
  const method = req.method.toUpperCase();

  // 1. Restrict HTTP Methods: only allow GET, HEAD, and OPTIONS on public site
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  // 2. Edge WAF: Block known automated attack scanners
  const badScanners = [
    'sqlmap', 'nikto', 'masscan', 'gobuster', 'dirbuster',
    'nuclei', 'wpscan', 'acunetix', 'nessus', 'zgrab', 'havij'
  ];
  if (badScanners.some(scanner => userAgent.includes(scanner))) {
    return new Response('Access Denied: Automated scan detected', {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  // 3. Edge WAF: Block probe attempts for sensitive files and admin endpoints
  const blockedPatterns = [
    '/.git', '/.env', '/.aws', '/.ssh', '/.vscode', '/.idea',
    '/wp-admin', '/wp-login', '/wp-content', '/xmlrpc.php',
    '/phpmyadmin', '/pma', '/adminer', '/config.json',
    '/eval-stdin.php', '/cgi-bin/', '/shell', '/.bash_history'
  ];
  if (blockedPatterns.some(pattern => pathname.startsWith(pattern) || pathname.includes(pattern))) {
    return new Response('Forbidden', {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  // 4. Enforce HTTPS and canonical www host (prevents insecure-download browser warnings)
  const isLocalHost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (!isLocalHost && (url.hostname === 'cinevaultapk.online' || url.protocol !== 'https:')) {
    url.protocol = 'https:';
    if (url.hostname === 'cinevaultapk.online') {
      url.hostname = 'www.cinevaultapk.online';
    }
    return Response.redirect(url.toString(), 301);
  }

  // 5. Short direct HTTPS download route for FireStick / Downloader app
  if (url.pathname === '/apk' || url.pathname === '/dl') {
    const safeOrigin = isLocalHost ? url.origin : `https://${url.host}`;
    return Response.redirect(`${safeOrigin}/downloads/CineVault.apk`, 302);
  }

  const res = await context.next();

  // 6. Enforce native APK attachment headers across all Android browsers, WebViews, and TV downloaders
  if (pathname.endsWith('.apk') && res.ok) {
    const headers = new Headers(res.headers);
    headers.set('Content-Type', 'application/vnd.android.package-archive');
    headers.set('Content-Disposition', 'attachment; filename="CineVault.apk"');
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(method === 'HEAD' ? null : res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  return res;
}
