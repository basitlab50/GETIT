export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const key = process.env.RESEND_API_KEY || process.env.VITE_RESEND_API_KEY || payload.apiKey;
    if (!key) {
      return res.status(500).json({ error: 'RESEND_API_KEY environment variable is not configured on the server.' });
    }
    const rawFrom = payload.from || 'GETIT Careers <careers@getitng.com>';
    const fromAddress = rawFrom.includes('onboarding@resend.dev')
      ? 'GETIT Careers <careers@getitng.com>'
      : rawFrom;
    const toList = Array.isArray(payload.to) ? payload.to : [payload.to];

    let response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: toList,
        subject: payload.subject || 'GETIT Notification',
        html: payload.html || '<p>GETIT Notification</p>',
      }),
    });

    let data = await response.json().catch(() => ({}));

    if (
      response.status === 403 &&
      data?.message &&
      data.message.includes('only send testing emails to your own email address')
    ) {
      const ownerMatch = data.message.match(/\(([^)]+@[^)]+)\)/);
      const verifiedOwnerEmail = ownerMatch ? ownerMatch[1] : 'basitlab50@gmail.com';

      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'GETIT Careers <onboarding@resend.dev>',
          to: [verifiedOwnerEmail],
          subject: `${payload.subject || 'GETIT Notification'} [Applicant: ${toList.join(', ')}]`,
          html: payload.html || '<p>GETIT Notification</p>',
        }),
      });
      data = await response.json().catch(() => ({}));
      data.routedToSandboxOwner = verifiedOwnerEmail;
    }

    return res.status(response.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Email dispatch failed' });
  }
}
