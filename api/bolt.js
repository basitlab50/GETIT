/**
 * =========================================================================
 * GETIT BOLT RIDE BOOKER API SERVERLESS PROXY (VERCEL)
 * =========================================================================
 * Routes Bolt OAuth2 + Ride Booker calls server-side so:
 *   1. Web browsers (admin.getitng.com) never hit CORS errors.
 *   2. BOLT_CLIENT_ID & BOLT_CLIENT_SECRET stay securely in Vercel Env Vars.
 */

let cachedToken = null;
let cachedTokenClientId = null;
let tokenExpiresAt = 0;

function getBoltEndpoints(isSandbox, sandboxUuid) {
  if (isSandbox) {
    const uuidParam = `uuid=${encodeURIComponent(sandboxUuid)}`;
    return {
      estimationUrl: `https://node.bolt.eu/ride-booker-api-sandbox/reseller/v2/sandbox/rides/estimations?${uuidParam}`,
      createUrl: `https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/rides/create?${uuidParam}`,
      detailsUrl: (rideId) =>
        `https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/rides/details?${uuidParam}&ride_id=${encodeURIComponent(rideId)}`,
      locationUrl: (rideId) =>
        `https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/rides/location?${uuidParam}&ride_id=${encodeURIComponent(rideId)}`,
      controlStateUrl: `https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/rides/control/state?${uuidParam}`,
      cancelUrl: `https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/rides/cancel?${uuidParam}`,
    };
  }
  return {
    estimationUrl: 'https://node.bolt.eu/ride-booker-api/reseller/v2/rides/estimations',
    createUrl: 'https://node.bolt.eu/ride-booker-api/reseller/v1/rides/create',
    detailsUrl: (rideId) =>
      `https://node.bolt.eu/ride-booker-api/reseller/v1/rides/details?ride_id=${encodeURIComponent(rideId)}`,
    locationUrl: (rideId) =>
      `https://node.bolt.eu/ride-booker-api/reseller/v1/rides/location?ride_id=${encodeURIComponent(rideId)}`,
    cancelUrl: 'https://node.bolt.eu/ride-booker-api/reseller/v1/rides/cancel',
  };
}

async function fetchBoltToken(clientId, clientSecret) {
  const now = Date.now();
  if (cachedToken && cachedTokenClientId === clientId && now < tokenExpiresAt) {
    return { access_token: cachedToken, expires_in: Math.round((tokenExpiresAt - now) / 1000) };
  }

  const params = new URLSearchParams();
  params.append('client_id', clientId);
  params.append('client_secret', clientSecret);
  params.append('grant_type', 'client_credentials');
  params.append('scope', 'ridebooker:api');

  const res = await fetch('https://oidc.bolt.eu/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Bolt OAuth failed (${res.status}): ${text}`);
  }

  const data = JSON.parse(text);
  cachedToken = data.access_token;
  cachedTokenClientId = clientId;
  const expiresInMs = (Number(data.expires_in) || 600) * 1000;
  tokenExpiresAt = now + Math.max(30000, expiresInMs - 60000);
  return data;
}

async function ensureSandboxUuid(token, providedUuid) {
  if (providedUuid) return providedUuid;
  const res = await fetch('https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/control/create', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      features: { webhooks: { enabled: false } },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.uuid) {
    throw new Error(`Failed to create Bolt sandbox session (${res.status}): ${data.message || JSON.stringify(data)}`);
  }
  return data.uuid;
}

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
    const action = String(payload.action || '').toLowerCase();

    const clientId = String(
      process.env.BOLT_CLIENT_ID ||
      process.env.VITE_BOLT_CLIENT_ID ||
      payload.clientId ||
      ''
    ).trim();
    const clientSecret = String(
      process.env.BOLT_CLIENT_SECRET ||
      process.env.VITE_BOLT_CLIENT_SECRET ||
      payload.clientSecret ||
      ''
    ).trim();
    const environment = String(
      payload.environment ||
      process.env.BOLT_ENVIRONMENT ||
      process.env.VITE_BOLT_ENVIRONMENT ||
      'sandbox'
    ).trim();

    if (!clientId || !clientSecret) {
      return res.status(500).json({
        error:
          'BOLT_CLIENT_ID and BOLT_CLIENT_SECRET are not configured on the server. Add them in Vercel Environment Variables.',
      });
    }

    const isSandbox = String(environment).toLowerCase() !== 'production';
    const tokenData = await fetchBoltToken(clientId, clientSecret);
    const token = tokenData.access_token;

    if (action === 'token' || action === 'ping') {
      return res.status(200).json({
        success: true,
        environment: isSandbox ? 'sandbox' : 'production',
        expiresIn: tokenData.expires_in,
      });
    }

    const sandboxUuid = isSandbox ? await ensureSandboxUuid(token, payload.sandboxUuid) : null;
    const endpoints = getBoltEndpoints(isSandbox, sandboxUuid);

    if (action === 'sandbox_session') {
      return res.status(200).json({
        success: true,
        sandboxUuid,
        isSandbox,
      });
    }

    if (action === 'estimate') {
      const rawStops = Array.isArray(payload.stops) ? payload.stops : [];
      const effectiveStops = isSandbox
        ? [
            { lat: 59.424163, lng: 24.747337 },
            { lat: 59.433827, lng: 24.744215 },
          ]
        : rawStops.map((s) => ({
            lat: Number(s.latitude ?? s.lat),
            lng: Number(s.longitude ?? s.lng),
          }));

      const boltRes = await fetch(endpoints.estimationUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          stops: effectiveStops,
          payment_methods: payload.paymentMethods || ['business'],
        }),
      });
      const data = await boltRes.json().catch(() => ({}));
      if (!boltRes.ok) {
        return res.status(boltRes.status).json({
          error: `Bolt Estimation Error (${boltRes.status}): ${data.message || JSON.stringify(data)}`,
          raw: data,
        });
      }

      const category = data.categories?.[0];
      const estimation = category?.estimations?.[0];
      return res.status(200).json({
        success: true,
        fareId: estimation?.fare_id,
        etaSeconds: estimation?.eta,
        price: estimation?.price,
        vehicleCategory: category?.vehicle_category,
        effectiveStops,
        sandboxUuid,
        isSandbox,
      });
    }

    if (action === 'create') {
      const rawStops = Array.isArray(payload.stops) ? payload.stops : [];
      const effectiveStops = isSandbox
        ? [
            { lat: 59.424163, lng: 24.747337 },
            { lat: 59.433827, lng: 24.744215 },
          ]
        : rawStops.map((s) => ({
            lat: Number(s.latitude ?? s.lat),
            lng: Number(s.longitude ?? s.lng),
          }));

      const boltRes = await fetch(endpoints.createUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fare_id: payload.fareId,
          user: {
            name: payload.customerName || 'Valued Customer',
            phone: payload.customerPhone || '+2348032941194',
          },
          stops: effectiveStops,
          note_to_driver: payload.note || 'GETIT Abuja Delivery',
        }),
      });
      const data = await boltRes.json().catch(() => ({}));
      if (!boltRes.ok) {
        return res.status(boltRes.status).json({
          error: `Bolt Create Ride Error (${boltRes.status}): ${data.message || JSON.stringify(data)}`,
          raw: data,
        });
      }

      if (isSandbox && endpoints.controlStateUrl && data.ride_id) {
        try {
          await fetch(endpoints.controlStateUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              ride_id: data.ride_id,
              ride_state: 'DRIVER_ON_ROUTE_TO_CLIENT',
            }),
          });
        } catch {}
      }

      return res.status(200).json({
        success: true,
        rideId: data.ride_id,
        sandboxUuid,
        isSandbox,
      });
    }

    if (action === 'details') {
      if (!payload.rideId) {
        return res.status(400).json({ error: 'rideId is required' });
      }
      const boltRes = await fetch(endpoints.detailsUrl(payload.rideId), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await boltRes.json().catch(() => ({}));
      if (!boltRes.ok) {
        return res.status(boltRes.status).json({
          error: `Bolt Details Error (${boltRes.status}): ${data.message || JSON.stringify(data)}`,
          raw: data,
        });
      }
      return res.status(200).json({ ...data, sandboxUuid, isSandbox });
    }

    if (action === 'location') {
      if (!payload.rideId) {
        return res.status(400).json({ error: 'rideId is required' });
      }
      const boltRes = await fetch(endpoints.locationUrl(payload.rideId), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await boltRes.json().catch(() => ({}));
      if (!boltRes.ok) {
        return res.status(boltRes.status).json({
          error: `Bolt Location Error (${boltRes.status}): ${data.message || JSON.stringify(data)}`,
          raw: data,
        });
      }
      return res.status(200).json(data);
    }

    if (action === 'advance_state') {
      if (!isSandbox || !endpoints.controlStateUrl) {
        return res.status(400).json({ error: 'advance_state is only available in sandbox mode' });
      }
      if (!payload.rideId) {
        return res.status(400).json({ error: 'rideId is required' });
      }
      const nextState = payload.nextState || 'ARRIVED_AT_CLIENT';
      const boltRes = await fetch(endpoints.controlStateUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ride_id: Number(payload.rideId),
          ride_state: nextState,
        }),
      });
      const data = await boltRes.json().catch(() => ({}));
      return res.status(boltRes.status).json({
        success: boltRes.ok,
        status: boltRes.status,
        nextState,
        sandboxUuid,
        data,
      });
    }

    if (action === 'cancel') {
      if (!payload.rideId) {
        return res.status(400).json({ error: 'rideId is required' });
      }
      const boltRes = await fetch(endpoints.cancelUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ride_id: Number(payload.rideId),
          reason: payload.reason || 'cancelled_by_reseller',
        }),
      });
      const data = await boltRes.json().catch(() => ({}));
      return res.status(boltRes.status).json({
        success: boltRes.ok,
        status: boltRes.status,
        data,
      });
    }

    return res.status(400).json({
      error: `Unsupported Bolt action "${action}". Expected: token, sandbox_session, estimate, create, details, location, advance_state, cancel.`,
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Bolt proxy error' });
  }
}
