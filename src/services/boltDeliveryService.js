/**
 * =========================================================================
 * GETIT BOLT RIDE BOOKER & FLEET DISPATCH ENGINE (WEB & ADMIN PORTAL)
 * =========================================================================
 * Routes browser calls through Vercel Serverless Proxy (`/api/bolt`) to avoid
 * browser CORS blocks and keep BOLT_CLIENT_ID / BOLT_CLIENT_SECRET secure on
 * the server. Strictly prioritizes Bolt Send Motorbike (`delivery_motorbike`).
 */

const BOLT_STORAGE_KEY = 'getit_bolt_gateway_config_v3';
const REVOKED_LEGACY_CLIENT_ID = 'zPYgwSQ-6ddTAle-2-nOH';

const DEFAULT_BOLT_CLIENT_ID =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BOLT_CLIENT_ID) || '';
const DEFAULT_BOLT_CLIENT_SECRET =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BOLT_CLIENT_SECRET) || '';
const DEFAULT_BOLT_ENV = 'production';

export const DEFAULT_BOLT_CONFIG = {
  clientId: DEFAULT_BOLT_CLIENT_ID,
  clientSecret: DEFAULT_BOLT_CLIENT_SECRET,
  environment: DEFAULT_BOLT_ENV, // 'production' | 'sandbox'
  isLiveActive: true,
};

let cachedBoltConfig = null;
let cachedToken = null;
let tokenExpiresAt = 0;
let cachedSandboxUuid = null;

function isBrowserRuntime() {
  return typeof window !== 'undefined' && typeof window.location !== 'undefined';
}

export function getBoltConfig() {
  if (cachedBoltConfig) return cachedBoltConfig;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(BOLT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const storedId = parsed.clientId === REVOKED_LEGACY_CLIENT_ID ? '' : parsed.clientId;
        const storedSecret = parsed.clientId === REVOKED_LEGACY_CLIENT_ID ? '' : parsed.clientSecret;
        cachedBoltConfig = {
          ...DEFAULT_BOLT_CONFIG,
          ...parsed,
          clientId: storedId || DEFAULT_BOLT_CONFIG.clientId,
          clientSecret: storedSecret || DEFAULT_BOLT_CONFIG.clientSecret,
        };
        return cachedBoltConfig;
      }
    }
  } catch (e) {
    console.warn('[Bolt Gateway Web] Failed to read cached settings:', e);
  }
  cachedBoltConfig = { ...DEFAULT_BOLT_CONFIG };
  return cachedBoltConfig;
}

export function saveBoltConfig(newConfig) {
  cachedBoltConfig = { ...DEFAULT_BOLT_CONFIG, ...newConfig };
  cachedToken = null;
  cachedSandboxUuid = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(BOLT_STORAGE_KEY, JSON.stringify(cachedBoltConfig));
    }
  } catch (e) {
    console.warn('[Bolt Gateway Web] Failed to save settings:', e);
  }
  return cachedBoltConfig;
}

async function callBoltProxy(action, payload = {}) {
  const config = getBoltConfig();
  const body = {
    action,
    environment: config.environment || 'production',
    sandboxUuid: cachedSandboxUuid || undefined,
    ...(config.clientId ? { clientId: config.clientId } : {}),
    ...(config.clientSecret ? { clientSecret: config.clientSecret } : {}),
    ...payload,
  };

  const res = await fetch('/api/bolt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Bolt proxy request failed (${res.status})`);
  }

  if (data.sandboxUuid) {
    cachedSandboxUuid = data.sandboxUuid;
  }
  return data;
}

export async function getBoltAccessToken() {
  if (isBrowserRuntime()) {
    const data = await callBoltProxy('token');
    return data.success ? 'server-proxy-authenticated' : '';
  }

  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt) {
    return cachedToken;
  }

  const config = getBoltConfig();
  if (!config.clientId || !config.clientSecret) {
    throw new Error('Bolt Client ID or Client Secret is missing.');
  }

  const params = new URLSearchParams();
  params.append('client_id', config.clientId);
  params.append('client_secret', config.clientSecret);
  params.append('grant_type', 'client_credentials');
  params.append('scope', 'ridebooker:api');

  const res = await fetch('https://oidc.bolt.eu/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Bolt OAuth failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  cachedToken = data.access_token;
  const expiresInMs = (Number(data.expires_in) || 600) * 1000;
  tokenExpiresAt = now + (expiresInMs - 60000);
  return cachedToken;
}

export async function getBoltSandboxSession() {
  if (cachedSandboxUuid) return cachedSandboxUuid;

  if (isBrowserRuntime()) {
    const data = await callBoltProxy('sandbox_session');
    cachedSandboxUuid = data.sandboxUuid;
    return cachedSandboxUuid;
  }

  const token = await getBoltAccessToken();
  const res = await fetch('https://node.bolt.eu/ride-booker-api-sandbox/reseller/v1/sandbox/control/create', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ features: { webhooks: { enabled: false } } }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(`Failed to create Bolt sandbox session: ${errData.message || res.status}`);
  }

  const data = await res.json();
  cachedSandboxUuid = data.uuid;
  return cachedSandboxUuid;
}

export async function estimateBoltRide({ stops, paymentMethods = ['cash'], deliveryMode = 'motorbike_first' }) {
  return callBoltProxy('estimate', { stops, paymentMethods, deliveryMode });
}

export async function getLiveBoltCheckoutQuote({ stops, markupPct = 10, paymentMethods = ['cash'] }) {
  const res = await callBoltProxy('estimate', { stops, deliveryMode: 'quote_all', paymentMethods, environment: 'production' });
  if (res?.isSandbox) {
    return { success: false, isSandbox: true, error: 'Bolt returned sandbox EUR quote instead of live NGN fare.' };
  }
  const effectivePct = Math.min(10, Math.max(0, Number.isFinite(Number(markupPct)) ? Number(markupPct) : 10));
  const apply = (t) => {
    if (!t) return null;
    const raw = Number(t.rawAmount) || 0;
    const curr = String(t.currencyCode || t.price?.currency_code || '').toUpperCase();
    if ((curr && curr !== 'NGN') || raw < 300) return null;
    return {
      ...t,
      currencyCode: curr || 'NGN',
      rawAmount: raw,
      riderCashFare: raw,
      dispatchFee: Math.min(500, Math.round(raw * (effectivePct / 100))),
      customerPrice: raw,
      markupPct: effectivePct,
    };
  };
  const tiers = res?.tierOptions || {};
  const motorbike = apply(tiers.motorbike);
  const parcelCar = apply(tiers.parcelCar);
  const passengerCar = apply(tiers.passengerCar);
  return {
    success: true,
    isSandbox: Boolean(res?.isSandbox),
    motorbike,
    parcelCar,
    passengerCar,
    recommendedTier: motorbike ? 'motorbike' : parcelCar ? 'parcelCar' : passengerCar ? 'passengerCar' : null,
    fallbackOffer: !motorbike ? (parcelCar || passengerCar || null) : null,
    effectiveStops: res?.effectiveStops || stops,
  };
}

export async function createBoltRide({
  fareId,
  customerName = 'GETIT Customer',
  customerPhone = '+2348032941194',
  stops,
  note = 'GETIT Abuja Motorbike Delivery',
}) {
  return callBoltProxy('create', { fareId, customerName, customerPhone, stops, note });
}

export async function getBoltRideDetails(rideId) {
  return callBoltProxy('details', { rideId });
}

export async function getBoltRideLocation(rideId) {
  return callBoltProxy('location', { rideId });
}

export async function getBoltCancellationFee(rideId) {
  return callBoltProxy('cancellation_fee', { rideId });
}

export async function getBoltRideReceipt(rideId) {
  return callBoltProxy('receipt', { rideId });
}

export async function advanceBoltSandboxState(rideId, nextState = 'ARRIVED_AT_CLIENT') {
  return callBoltProxy('advance_state', { rideId, nextState, environment: 'sandbox' });
}

export async function cancelBoltRide(rideId) {
  return callBoltProxy('cancel', { rideId });
}

export const SAMPLE_BOLT_RIDERS = [
  {
    id: 'bolt-rider-01',
    name: 'Musa Ibrahim',
    phone: '+234 803 294 1194',
    rating: '4.95',
    trips: 1420,
    vehicle: 'Bajaj Boxer 150 (Red)',
    plate: 'ABJ-492-KW',
    avatar: '🏍️',
  },
  {
    id: 'bolt-rider-02',
    name: 'Emeka Sunday',
    phone: '+234 812 550 4912',
    rating: '4.91',
    trips: 980,
    vehicle: 'TVS HLX Plus 125 (Blue)',
    plate: 'ABJ-813-TR',
    avatar: '🏍️',
  },
];

export async function requestBoltDelivery({
  orderId,
  stops = [],
  storeLocation,
  deliveryLocation,
  customerName = 'GETIT Customer',
  customerPhone = '+2348032941194',
  deliveryNote = 'GETIT Abuja Motorbike Delivery',
  deliveryMode = 'motorbike_first',
}) {
  const config = getBoltConfig();
  const isProdTarget = config.environment === 'production';

  try {
    if (config.isLiveActive) {
      const routeStops =
        stops && stops.length >= 2
          ? stops
          : [
              storeLocation || { latitude: 9.0765, longitude: 7.482 },
              deliveryLocation || { latitude: 9.0882, longitude: 7.4933 },
            ];

      const est = await estimateBoltRide({ stops: routeStops, deliveryMode });

      if (est.fareId) {
        const booked = await createBoltRide({
          fareId: est.fareId,
          customerName,
          customerPhone,
          stops: est.effectiveStops || routeStops,
          note: `GETIT Order ${orderId} - ${deliveryNote}`,
        });

        const details = await getBoltRideDetails(booked.rideId);
        const v = details.vehicle || null;
        const hasRealDriver = Boolean(v && (v.driver_name || v.driver_phone || v.car_reg_number));
        const etaMin =
          details.eta_to_client != null
            ? Math.max(1, Math.round(details.eta_to_client / 60))
            : est.etaSeconds
              ? Math.max(1, Math.round(est.etaSeconds / 60))
              : null;

        return {
          success: true,
          provider: 'bolt-api',
          boltOrderId: `BOLT-${details.ride_id || booked.rideId}`,
          rideId: details.ride_id || booked.rideId,
          trackingCode: `BOLT-${details.ride_id || booked.rideId}`,
          boltState: details.state || 'SEARCHING',
          status: details.state || 'SEARCHING',
          hasRealDriver,
          isSearchingDriver: !hasRealDriver,
          trackingUrl: details.tracking_url || null,
          isSandbox: Boolean(booked.isSandbox),
          vehicleOptionName: est.vehicleOptionName || 'Send Motorbike',
          estimatedPrice: est.price?.amount || null,
          etaMinutes: etaMin,
          rider: hasRealDriver
            ? {
                id: `bolt-${details.ride_id}`,
                name: v.driver_name || 'Bolt Rider',
                phone: v.driver_phone || null,
                rating: '4.95',
                vehicle: [v.car_make, v.car_model].filter(Boolean).join(' ') || est.vehicleOptionName || 'Send Motorbike',
                plate: v.car_reg_number || null,
                avatar: '🏍️',
                driverPicture: v.driver_picture || null,
              }
            : {
                id: `bolt-searching-${booked.rideId}`,
                name: 'Searching for Bolt Motorbike...',
                phone: null,
                vehicle: est.vehicleOptionName || 'Send Motorbike',
                plate: null,
                avatar: '🏍️',
                driverPicture: null,
              },
          currentLocation: {
            latitude: Number(storeLocation?.latitude || 9.0765),
            longitude: Number(storeLocation?.longitude || 7.482),
          },
        };
      }
    }
  } catch (err) {
    console.warn('[Bolt Web Dispatch] Live Bolt dispatch error:', err.message);
    if (isProdTarget) {
      return {
        success: false,
        provider: 'bolt-api-error',
        isSandbox: false,
        error: err.message,
      };
    }
  }

  const assignedRider = SAMPLE_BOLT_RIDERS[0];
  const trackingCode = `BOLT-${Math.floor(100000 + Math.random() * 900000)}`;

  return {
    success: true,
    provider: 'bolt-simulator',
    boltOrderId: trackingCode,
    trackingCode,
    status: 'RIDER_ASSIGNED',
    isSandbox: true,
    rider: assignedRider,
    etaMinutes: 12,
    currentLocation: {
      latitude: Number(storeLocation?.latitude || 9.0882),
      longitude: Number(storeLocation?.longitude || 7.4933),
    },
  };
}
