/**
 * =========================================================================
 * GETIT BOLT RIDE BOOKER API SERVERLESS PROXY (VERCEL)
 * =========================================================================
 * Routes Bolt OAuth2 + Ride Booker calls server-side so:
 *   1. Web browsers (admin.getitng.com) never hit CORS errors.
 *   2. BOLT_CLIENT_ID & BOLT_CLIENT_SECRET stay securely in Vercel Env Vars.
 *   3. Delivery dispatches strictly prioritize Send Motorbike (delivery_motorbike),
 *      supporting live 3-tier checkout quotes (`quote_all`) and explicit customer-approved
 *      fallback: Tier 1 Send Motorbike -> Tier 2 Bolt Send (Parcel Car) -> Tier 3 Bolt Car
 *      (Parcel Only — No Passenger, only if BOTH motorbike and Bolt Send car are unavailable).
 */

let cachedToken = null;
let cachedTokenClientId = null;
let tokenExpiresAt = 0;

function normalizeE164Phone(rawPhone, fallback = '+2348032941194') {
  const cleaned = String(rawPhone || '').replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return fallback;
  if (/^\+\d{10,15}$/.test(cleaned)) return cleaned;
  if (/^0[789]\d{9}$/.test(cleaned)) return `+234${cleaned.slice(1)}`;
  if (/^234\d{10}$/.test(cleaned)) return `+${cleaned}`;
  if (/^[789]\d{9}$/.test(cleaned)) return `+234${cleaned}`;
  return fallback;
}

function sanitizeStops(rawStops) {
  const list = Array.isArray(rawStops) ? rawStops : [];
  const mapped = list
    .map((s) => ({
      lat: Number(s?.latitude ?? s?.lat),
      lng: Number(s?.longitude ?? s?.lng),
    }))
    .filter(
      (s) =>
        Number.isFinite(s.lat) &&
        Number.isFinite(s.lng) &&
        Math.abs(s.lat) > 0.001 &&
        Math.abs(s.lng) > 0.001
    );
  // Bolt Ride Booker accepts 2..4 stops; if > 4, keep first 3 pickups + final drop-off
  if (mapped.length > 4) {
    return [...mapped.slice(0, 3), mapped[mapped.length - 1]];
  }
  return mapped;
}

function isMotorbikeCategory(cat) {
  const optType = String(cat?.vehicle_option?.type || '').toLowerCase();
  const optName = String(cat?.vehicle_option?.name || '').toLowerCase();
  const vehCat = String(cat?.vehicle_category || '').toLowerCase();
  return (
    optType === 'delivery_motorbike' ||
    optType.includes('motorbike') ||
    optType.includes('moto') ||
    optName.includes('motorbike') ||
    optName.includes('bike') ||
    vehCat.includes('motorbike')
  );
}

function isBoltSendCarCategory(cat) {
  const optType = String(cat?.vehicle_option?.type || '').toLowerCase();
  const optName = String(cat?.vehicle_option?.name || '').toLowerCase();
  const vehCat = String(cat?.vehicle_category || '').toLowerCase();
  if (isMotorbikeCategory(cat)) return false;
  return (
    vehCat === 'delivery' ||
    optType === 'delivery' ||
    optName.includes('bolt send') ||
    optName.includes('delivery')
  );
}

function isStandardPassengerCarCategory(cat) {
  if (isMotorbikeCategory(cat) || isBoltSendCarCategory(cat)) return false;
  const optType = String(cat?.vehicle_option?.type || '').toLowerCase();
  const optName = String(cat?.vehicle_option?.name || '').toLowerCase();
  const vehCat = String(cat?.vehicle_category || '').toLowerCase();
  return vehCat === 'standard' || optType === 'standard' || optName === 'bolt';
}

function extractNumericPrice(priceObj) {
  if (!priceObj) return null;
  const maxAmt = Number(priceObj.maximum_amount);
  if (Number.isFinite(maxAmt) && maxAmt > 0) return Math.round(maxAmt);
  const minAmt = Number(priceObj.minimum_amount);
  if (Number.isFinite(minAmt) && minAmt > 0) return Math.round(minAmt);
  const rawStr = String(priceObj.amount || '').replace(/[^\d.]/g, '');
  const parsed = parseFloat(rawStr);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

function pickAvailableEstimation(cat) {
  const ests = Array.isArray(cat?.estimations) ? cat.estimations : [];
  return (
    ests.find((e) => e && e.fare_id && e.eta !== null && e.eta !== undefined) ||
    null
  );
}

function formatTierOption(cat, est, tier) {
  if (!cat || !est?.fare_id) return null;
  const rawAmount = extractNumericPrice(est.price);
  const currencyCode = String(est.price?.currency_code || est.price?.currency || '').toUpperCase() || null;
  const etaSeconds = est.eta !== null && est.eta !== undefined ? Number(est.eta) : null;
  return {
    tier, // 'motorbike' | 'parcelCar' | 'passengerCar'
    fareId: est.fare_id,
    etaSeconds,
    etaMinutes: etaSeconds !== null ? Math.max(1, Math.round(etaSeconds / 60)) : null,
    price: est.price || null,
    rawAmount,
    currencyCode,
    formattedPrice: est.price?.amount || (rawAmount ? `₦${rawAmount.toLocaleString()}` : null),
    vehicleCategory: cat.vehicle_category,
    vehicleOptionType: cat.vehicle_option?.type || cat.vehicle_category,
    vehicleOptionName:
      cat.vehicle_option?.name ||
      (tier === 'motorbike' ? 'Send Motorbike' : tier === 'parcelCar' ? 'Bolt Send' : 'Bolt Car'),
    isPassengerCar: tier === 'passengerCar',
  };
}

function buildTierOptions(categories, { isSandbox } = {}) {
  const list = Array.isArray(categories) ? categories : [];

  if (isSandbox) {
    for (const c of list) {
      const est = pickAvailableEstimation(c) || (c?.estimations || []).find((e) => e?.fare_id);
      if (est) {
        const opt = formatTierOption(c, est, 'motorbike');
        return { motorbike: opt, parcelCar: null, passengerCar: null };
      }
    }
    return { motorbike: null, parcelCar: null, passengerCar: null };
  }

  let motorbike = null;
  let parcelCar = null;
  let passengerCar = null;
  let anyOtherCar = null;

  for (const c of list) {
    const est = pickAvailableEstimation(c);
    if (!est) continue;

    if (!motorbike && isMotorbikeCategory(c)) {
      motorbike = formatTierOption(c, est, 'motorbike');
      continue;
    }
    if (!parcelCar && isBoltSendCarCategory(c)) {
      parcelCar = formatTierOption(c, est, 'parcelCar');
      continue;
    }
    if (!passengerCar && isStandardPassengerCarCategory(c)) {
      passengerCar = formatTierOption(c, est, 'passengerCar');
      continue;
    }
    if (!isMotorbikeCategory(c) && !isBoltSendCarCategory(c)) {
      const candidate = formatTierOption(c, est, 'passengerCar');
      if (
        candidate &&
        (!anyOtherCar || (candidate.rawAmount || Infinity) < (anyOtherCar.rawAmount || Infinity))
      ) {
        anyOtherCar = candidate;
      }
    }
  }

  return {
    motorbike,
    parcelCar,
    passengerCar: passengerCar || anyOtherCar,
  };
}

function selectDeliveryCategory(categories, { isSandbox, deliveryMode = 'motorbike_first', allowPassengerFallback = false } = {}) {
  const tiers = buildTierOptions(categories, { isSandbox });
  const mode = String(deliveryMode || 'motorbike_first').toLowerCase();

  if (isSandbox) {
    if (tiers.motorbike) {
      return { selected: tiers.motorbike, matchedKind: 'sandbox', tierOptions: tiers, fallbackOffer: null };
    }
    return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer: null };
  }

  if (mode === 'quote_all') {
    const chosen = tiers.motorbike || tiers.parcelCar || tiers.passengerCar || null;
    const matchedKind = tiers.motorbike
      ? 'delivery_motorbike'
      : tiers.parcelCar
        ? 'delivery_car'
        : tiers.passengerCar
          ? 'passenger_car'
          : 'none';
    return {
      selected: chosen,
      matchedKind,
      tierOptions: tiers,
      fallbackOffer: !tiers.motorbike ? (tiers.parcelCar || tiers.passengerCar || null) : null,
    };
  }

  if (mode === 'motorbike_only') {
    if (tiers.motorbike) {
      return { selected: tiers.motorbike, matchedKind: 'delivery_motorbike', tierOptions: tiers, fallbackOffer: null };
    }
    // Tier 2 first (Bolt Send Parcel Car), Tier 3 ONLY if neither motorbike nor Bolt Send Car is available!
    const fallbackOffer = tiers.parcelCar || tiers.passengerCar || null;
    return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer };
  }

  if (mode === 'parcel_car_only') {
    if (tiers.parcelCar) {
      return { selected: tiers.parcelCar, matchedKind: 'delivery_car', tierOptions: tiers, fallbackOffer: null };
    }
    // If Bolt Send car disappeared, offer Passenger Car (or motorbike if one became available)
    const fallbackOffer = tiers.passengerCar || null;
    return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer };
  }

  if (mode === 'passenger_car_approved') {
    if (tiers.passengerCar) {
      return { selected: tiers.passengerCar, matchedKind: 'passenger_car_approved', tierOptions: tiers, fallbackOffer: null };
    }
    return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer: null };
  }

  // Legacy default: motorbike_first (motorbike -> parcelCar; passenger only if explicitly opted-in)
  if (tiers.motorbike) {
    return { selected: tiers.motorbike, matchedKind: 'delivery_motorbike', tierOptions: tiers, fallbackOffer: null };
  }
  if (tiers.parcelCar) {
    return { selected: tiers.parcelCar, matchedKind: 'delivery_car', tierOptions: tiers, fallbackOffer: null };
  }
  if (allowPassengerFallback && tiers.passengerCar) {
    return { selected: tiers.passengerCar, matchedKind: 'passenger_fallback', tierOptions: tiers, fallbackOffer: null };
  }
  return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer: tiers.passengerCar || null };
}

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
      cancellationFeeUrl: (rideId) =>
        `https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/rides/cancellation_fee?${uuidParam}&ride_id=${encodeURIComponent(rideId)}`,
      receiptUrl: (rideId) =>
        `https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/rides/receipt?${uuidParam}&ride_id=${encodeURIComponent(rideId)}`,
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
    cancellationFeeUrl: (rideId) =>
      `https://node.bolt.eu/ride-booker-api/reseller/v1/rides/cancellation_fee?ride_id=${encodeURIComponent(rideId)}`,
    receiptUrl: (rideId) =>
      `https://node.bolt.eu/ride-booker-api/reseller/v1/rides/receipt?ride_id=${encodeURIComponent(rideId)}`,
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
    // Default strictly to 'production' unless caller explicitly requests 'sandbox'
    // (prevents stale Vercel dashboard VITE_BOLT_ENVIRONMENT=sandbox env vars from hijacking live Abuja orders with EUR sandbox fares!)
    const environment = String(payload.environment || 'production').trim();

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
      const effectiveStops = isSandbox
        ? [
            { lat: 59.424163, lng: 24.747337 },
            { lat: 59.433827, lng: 24.744215 },
          ]
        : sanitizeStops(payload.stops);

      if (effectiveStops.length < 2) {
        return res.status(400).json({
          error: 'At least 2 valid GPS stops (pickup shop + customer drop-off) are required for Bolt estimation.',
        });
      }

      const requestedPaymentMethods =
        Array.isArray(payload.paymentMethods) && payload.paymentMethods.length > 0
          ? payload.paymentMethods
          : ['cash'];

      const boltRes = await fetch(endpoints.estimationUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          stops: effectiveStops,
          payment_methods: requestedPaymentMethods,
        }),
      });
      const data = await boltRes.json().catch(() => ({}));
      if (!boltRes.ok) {
        return res.status(boltRes.status).json({
          error: `Bolt Estimation Error (${boltRes.status}): ${data.message || JSON.stringify(data)}`,
          raw: data,
        });
      }

      const requestedMode = String(payload.deliveryMode || 'motorbike_first').toLowerCase();
      const { selected, matchedKind, tierOptions, fallbackOffer } = selectDeliveryCategory(data.categories, {
        isSandbox,
        deliveryMode: requestedMode,
        allowPassengerFallback: Boolean(payload.allowPassengerFallback),
      });

      const availableSummary = (data.categories || []).map((c) => ({
        vehicleCategory: c.vehicle_category,
        optionType: c.vehicle_option?.type,
        optionName: c.vehicle_option?.name,
        eta: c.estimations?.[0]?.eta ?? null,
        price: c.estimations?.[0]?.price?.amount ?? null,
        rawAmount: extractNumericPrice(c.estimations?.[0]?.price),
      }));

      // Use autosnapped stops from Bolt if returned so create() matches estimate() exactly
      const snappedStops =
        Array.isArray(data.stops) && data.stops.length === effectiveStops.length
          ? sanitizeStops(data.stops)
          : effectiveStops;
      const finalStops = snappedStops.length >= 2 ? snappedStops : effectiveStops;

      const recommendedTier = tierOptions.motorbike
        ? 'motorbike'
        : tierOptions.parcelCar
          ? 'parcelCar'
          : tierOptions.passengerCar
            ? 'passengerCar'
            : null;

      // Checkout live quote mode always returns 200 with all 3 tiers so the customer can see availability & pick fallback
      if (requestedMode === 'quote_all') {
        return res.status(200).json({
          success: true,
          deliveryMode: 'quote_all',
          paymentMethod: requestedPaymentMethods[0] || 'cash',
          tierOptions,
          recommendedTier,
          fallbackOffer,
          fareId: selected?.fareId || null,
          etaSeconds: selected?.etaSeconds ?? null,
          price: selected?.price || null,
          rawAmount: selected?.rawAmount ?? null,
          vehicleCategory: selected?.vehicleCategory || null,
          vehicleOptionType: selected?.vehicleOptionType || null,
          vehicleOptionName: selected?.vehicleOptionName || null,
          matchedKind,
          availableCategories: availableSummary,
          effectiveStops: finalStops,
          sandboxUuid,
          isSandbox,
        });
      }

      if (!selected || !selected.fareId) {
        const code =
          requestedMode === 'motorbike_only'
            ? 'MOTORBIKE_UNAVAILABLE'
            : requestedMode === 'parcel_car_only'
              ? 'PARCEL_CAR_UNAVAILABLE'
              : 'NO_VEHICLE_AVAILABLE';

        const errMessage =
          requestedMode === 'motorbike_only'
            ? fallbackOffer?.tier === 'parcelCar'
              ? 'No Bolt Send Motorbike is currently available nearby. Bolt Send (Parcel Car) is available for customer approval.'
              : fallbackOffer?.tier === 'passengerCar'
                ? 'No Bolt Send Motorbike or Bolt Send Parcel Car is currently available nearby. A Bolt Car (Parcel Only) is available for customer approval.'
                : 'No Bolt Send Motorbike or delivery vehicle is currently available near the pickup location right now. Please retry in a moment.'
            : requestedMode === 'parcel_car_only'
              ? fallbackOffer?.tier === 'passengerCar'
                ? 'Bolt Send (Parcel Car) is currently unavailable. A Bolt Car (Parcel Only) is available for customer approval.'
                : 'No Bolt Send Parcel Car is currently available nearby. Please retry in a moment.'
              : 'No Bolt delivery vehicle is currently available near the pickup location. Please retry in a moment.';

        return res.status(409).json({
          error: errMessage,
          code,
          fallbackOffer,
          tierOptions,
          recommendedTier,
          availableCategories: availableSummary,
          effectiveStops: finalStops,
          isSandbox,
        });
      }

      return res.status(200).json({
        success: true,
        paymentMethod: requestedPaymentMethods[0] || 'cash',
        fareId: selected.fareId,
        etaSeconds: selected.etaSeconds,
        price: selected.price,
        rawAmount: selected.rawAmount,
        vehicleCategory: selected.vehicleCategory,
        vehicleOptionType: selected.vehicleOptionType,
        vehicleOptionName: selected.vehicleOptionName,
        matchedKind,
        tierOptions,
        recommendedTier,
        availableCategories: availableSummary,
        effectiveStops: finalStops,
        sandboxUuid,
        isSandbox,
      });
    }

    if (action === 'create') {
      const effectiveStops = isSandbox
        ? [
            { lat: 59.424163, lng: 24.747337 },
            { lat: 59.433827, lng: 24.744215 },
          ]
        : sanitizeStops(payload.stops);

      if (effectiveStops.length < 2) {
        return res.status(400).json({
          error: 'At least 2 valid GPS stops (pickup shop + customer drop-off) are required to create a Bolt delivery.',
        });
      }
      if (!payload.fareId) {
        return res.status(400).json({ error: 'fareId is required to create a Bolt ride.' });
      }

      const normalizedPhone = normalizeE164Phone(payload.customerPhone, '+2348032941194');
      const boltRes = await fetch(endpoints.createUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fare_id: payload.fareId,
          user: {
            name: String(payload.customerName || 'GETIT Customer').trim().slice(0, 80),
            phone: normalizedPhone,
          },
          stops: effectiveStops,
          note_to_driver: String(payload.note || 'GETIT Abuja Motorbike Delivery').trim().slice(0, 500),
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
        normalizedPhone,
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
          boltErrorCode: data.message || data.code || null,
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
          boltErrorCode: data.message || data.code || null,
          raw: data,
        });
      }
      return res.status(200).json({ ...data, isSandbox });
    }

    if (action === 'cancellation_fee') {
      if (!payload.rideId) {
        return res.status(400).json({ error: 'rideId is required' });
      }
      const boltRes = await fetch(endpoints.cancellationFeeUrl(payload.rideId), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await boltRes.json().catch(() => ({}));
      if (!boltRes.ok) {
        return res.status(boltRes.status).json({
          error: `Bolt Cancellation Fee Error (${boltRes.status}): ${data.message || JSON.stringify(data)}`,
          boltErrorCode: data.message || data.code || null,
          raw: data,
        });
      }
      return res.status(200).json({ success: true, ...data, isSandbox });
    }

    if (action === 'receipt') {
      if (!payload.rideId) {
        return res.status(400).json({ error: 'rideId is required' });
      }
      const boltRes = await fetch(endpoints.receiptUrl(payload.rideId), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await boltRes.json().catch(() => ({}));
      if (!boltRes.ok) {
        return res.status(boltRes.status).json({
          error: `Bolt Receipt Error (${boltRes.status}): ${data.message || JSON.stringify(data)}`,
          boltErrorCode: data.message || data.code || null,
          raw: data,
        });
      }
      return res.status(200).json({ success: true, ...data, isSandbox });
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
      // Bolt Ride Booker /rides/cancel accepts { ride_id } — sending non-enum `reason` strings causes HTTP 400 INVALID_REQUEST!
      const cancelBody = { ride_id: Number(payload.rideId) };
      const boltRes = await fetch(endpoints.cancelUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cancelBody),
      });
      const rawText = await boltRes.text().catch(() => '');
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { rawText };
      }
      return res.status(boltRes.status).json({
        success: boltRes.ok,
        status: boltRes.status,
        boltErrorCode: data.message || data.code || null,
        data,
      });
    }

    return res.status(400).json({
      error: `Unsupported Bolt action "${action}". Expected: token, sandbox_session, estimate, create, details, location, cancellation_fee, receipt, advance_state, cancel.`,
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Bolt proxy error' });
  }
}
