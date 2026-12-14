import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * =========================================================================
 * GETIT BOLT RIDE BOOKER & LIVE MOTORBIKE DISPATCH ENGINE (MOBILE)
 * =========================================================================
 * Official Bolt Ride Booker API Integration:
 * - Strictly prioritizes Bolt Send Motorbike (`delivery_motorbike`),
 *   falling back only to Bolt Send (`delivery`) — never passenger taxis.
 * - Routes through GETIT Vercel Proxy (`/api/bolt`) with direct OAuth fallback.
 * - Real Production lifecycle support: SEARCHING -> DRIVER_ON_ROUTE_TO_CLIENT
 *   -> ARRIVED_AT_CLIENT -> DRIVING_WITH_CLIENT -> COMPLETED.
 * - Live details polling (10s), live GPS location polling (4s), cancellation
 *   fee check, ride cancellation, and final receipt fetch.
 */

const BOLT_STORAGE_KEY = 'getit_bolt_gateway_config_v3';
const REVOKED_LEGACY_CLIENT_ID = 'zPYgwSQ-6ddTAle-2-nOH';
const BOLT_PROXY_URL =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_BOLT_PROXY_URL) ||
  'https://admin.getitng.com/api/bolt';

const DEFAULT_BOLT_CLIENT_ID =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_BOLT_CLIENT_ID) || '';
const DEFAULT_BOLT_CLIENT_SECRET =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_BOLT_CLIENT_SECRET) || '';
// Always default live mobile dispatch & pricing to Bolt Production Abuja NGN
// (never let a stale Metro-cached EXPO_PUBLIC_BOLT_ENVIRONMENT=sandbox inject EUR sandbox fares!)
const DEFAULT_BOLT_ENV = 'production';

export const DEFAULT_BOLT_CONFIG = {
  clientId: DEFAULT_BOLT_CLIENT_ID,
  clientSecret: DEFAULT_BOLT_CLIENT_SECRET,
  environment: DEFAULT_BOLT_ENV, // 'production' | 'sandbox'
  isLiveActive: true,
};

export const BOLT_TERMINAL_STATES = new Set([
  'COMPLETED',
  'FINISHED',
  'CANCELLED',
  'CLIENT_CANCELLED',
  'CLIENT_DID_NOT_SHOW',
  'NO_DRIVER_FOUND',
  'PAYMENT_BOOKING_FAILED',
]);

export const BOLT_CANCELLABLE_STATES = new Set([
  'SEARCHING',
  'HEADING_TO_STORE',
  'DRIVER_ON_ROUTE_TO_CLIENT',
  'ARRIVED_AT_CLIENT',
]);

let cachedBoltConfig = null;
let cachedToken = null;
let tokenExpiresAt = 0;
let cachedSandboxUuid = null;

export function normalizeE164Phone(rawPhone, fallback = '+2348032941194') {
  const cleaned = String(rawPhone || '').replace(/[\s\-()]/g, '').trim();
  if (!cleaned) return fallback;
  if (/^\+\d{10,15}$/.test(cleaned)) return cleaned;
  if (/^0[789]\d{9}$/.test(cleaned)) return `+234${cleaned.slice(1)}`;
  if (/^234\d{10}$/.test(cleaned)) return `+${cleaned}`;
  if (/^[789]\d{9}$/.test(cleaned)) return `+234${cleaned}`;
  return fallback;
}

function toLatLng(point) {
  if (!point) return null;
  const lat = Number(point.latitude ?? point.lat);
  const lng = Number(point.longitude ?? point.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) < 0.001 || Math.abs(lng) < 0.001) {
    return null;
  }
  return { lat, lng };
}

/**
 * Always builds valid Bolt stops: [Shop 1, (Shop 2..3), Customer Drop-off]
 * Guarantees 2..4 stops and guarantees final stop is the customer's delivery GPS.
 */
export function buildBoltRouteStops(pickupStops = [], storeLocation = null, deliveryLocation = null) {
  const pickups = [];
  const rawPickups = Array.isArray(pickupStops) && pickupStops.length > 0 ? pickupStops : [storeLocation];

  for (const s of rawPickups) {
    const pt = toLatLng(s);
    if (!pt) continue;
    const isDup = pickups.some(
      (p) => Math.abs(p.lat - pt.lat) < 0.00015 && Math.abs(p.lng - pt.lng) < 0.00015
    );
    if (!isDup) pickups.push(pt);
    if (pickups.length >= 3) break; // Bolt max 4 stops total => max 3 pickups + 1 drop-off
  }

  if (pickups.length === 0) {
    const fallbackPickup = toLatLng(storeLocation) || { lat: 9.0765, lng: 7.4820 };
    pickups.push(fallbackPickup);
  }

  const dropoff = toLatLng(deliveryLocation);
  if (dropoff) {
    const last = pickups[pickups.length - 1];
    const sameAsLast =
      last && Math.abs(last.lat - dropoff.lat) < 0.00015 && Math.abs(last.lng - dropoff.lng) < 0.00015;
    if (!sameAsLast) {
      return [...pickups, dropoff];
    }
    // Offset slightly only if test shop & customer are at exact identical GPS pin (Bolt requires distinct stops)
    return [...pickups, { lat: Number((dropoff.lat + 0.0015).toFixed(6)), lng: Number((dropoff.lng + 0.0015).toFixed(6)) }];
  }

  if (pickups.length >= 2) return pickups;
  return [pickups[0], { lat: 9.0882, lng: 7.4933 }];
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
  return ests.find((e) => e && e.fare_id && e.eta !== null && e.eta !== undefined) || null;
}

function formatTierOption(cat, est, tier) {
  if (!cat || !est?.fare_id) return null;
  const rawAmount = extractNumericPrice(est.price);
  const currencyCode = String(est.price?.currency_code || est.price?.currency || '').toUpperCase() || null;
  const etaSeconds = est.eta !== null && est.eta !== undefined ? Number(est.eta) : null;
  return {
    tier,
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
        return { motorbike: formatTierOption(c, est, 'motorbike'), parcelCar: null, passengerCar: null };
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
      if (candidate && (!anyOtherCar || (candidate.rawAmount || Infinity) < (anyOtherCar.rawAmount || Infinity))) {
        anyOtherCar = candidate;
      }
    }
  }

  return { motorbike, parcelCar, passengerCar: passengerCar || anyOtherCar };
}

function applyMarkupToTierOption(tierOpt, markupPct = 10, { isSandbox = false, maxDispatchFee = 500 } = {}) {
  if (!tierOpt) return null;
  const currencyCode = String(tierOpt.currencyCode || tierOpt.price?.currency_code || tierOpt.price?.currency || '').toUpperCase();
  const raw = Number(tierOpt.rawAmount) || extractNumericPrice(tierOpt.price) || 0;
  // Strictly reject non-NGN (e.g. EUR €12.50 sandbox fares) or impossible Naira amounts (< ₦300)
  if (isSandbox || (currencyCode && currencyCode !== 'NGN') || raw < 300) {
    return null;
  }
  const effectivePct = Math.min(10, Math.max(0, Number.isFinite(Number(markupPct)) ? Number(markupPct) : 10));
  const dispatchFee = Math.min(maxDispatchFee, Math.round(raw * (effectivePct / 100)));
  return {
    ...tierOpt,
    currencyCode: currencyCode || 'NGN',
    rawAmount: raw, // Exact Bolt cash fare paid directly to rider on arrival
    riderCashFare: raw,
    dispatchFee, // GETIT's capped 10% (max ₦500) online dispatch service fee
    customerPrice: raw, // Kept equal to raw cash fare for 1-to-1 transparency with Bolt driver app
    markupPct: effectivePct,
  };
}

function selectDeliveryCategory(categories, { isSandbox, deliveryMode = 'motorbike_first' } = {}) {
  const tiers = buildTierOptions(categories, { isSandbox });
  const mode = String(deliveryMode || 'motorbike_first').toLowerCase();

  if (isSandbox) {
    return tiers.motorbike
      ? { selected: tiers.motorbike, matchedKind: 'sandbox', tierOptions: tiers, fallbackOffer: null }
      : { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer: null };
  }

  if (mode === 'quote_all') {
    const chosen = tiers.motorbike || tiers.parcelCar || tiers.passengerCar || null;
    return {
      selected: chosen,
      matchedKind: tiers.motorbike ? 'delivery_motorbike' : tiers.parcelCar ? 'delivery_car' : tiers.passengerCar ? 'passenger_car' : 'none',
      tierOptions: tiers,
      fallbackOffer: !tiers.motorbike ? (tiers.parcelCar || tiers.passengerCar || null) : null,
    };
  }
  if (mode === 'motorbike_only') {
    if (tiers.motorbike) return { selected: tiers.motorbike, matchedKind: 'delivery_motorbike', tierOptions: tiers, fallbackOffer: null };
    return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer: tiers.parcelCar || tiers.passengerCar || null };
  }
  if (mode === 'parcel_car_only') {
    if (tiers.parcelCar) return { selected: tiers.parcelCar, matchedKind: 'delivery_car', tierOptions: tiers, fallbackOffer: null };
    return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer: tiers.passengerCar || null };
  }
  if (mode === 'passenger_car_approved') {
    if (tiers.passengerCar) return { selected: tiers.passengerCar, matchedKind: 'passenger_car_approved', tierOptions: tiers, fallbackOffer: null };
    return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer: null };
  }
  if (tiers.motorbike) return { selected: tiers.motorbike, matchedKind: 'delivery_motorbike', tierOptions: tiers, fallbackOffer: null };
  if (tiers.parcelCar) return { selected: tiers.parcelCar, matchedKind: 'delivery_car', tierOptions: tiers, fallbackOffer: null };
  return { selected: null, matchedKind: 'none', tierOptions: tiers, fallbackOffer: tiers.passengerCar || null };
}

export async function getBoltConfig() {
  if (cachedBoltConfig && cachedBoltConfig.environment) return cachedBoltConfig;
  try {
    const raw = await AsyncStorage.getItem(BOLT_STORAGE_KEY);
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
  } catch (e) {
    console.warn('[Bolt Gateway] Failed to read cached settings:', e);
  }
  cachedBoltConfig = { ...DEFAULT_BOLT_CONFIG };
  return cachedBoltConfig;
}

export async function saveBoltConfig(newConfig) {
  cachedBoltConfig = { ...DEFAULT_BOLT_CONFIG, ...newConfig };
  cachedToken = null;
  cachedSandboxUuid = null;
  try {
    await AsyncStorage.setItem(BOLT_STORAGE_KEY, JSON.stringify(cachedBoltConfig));
  } catch (e) {
    console.warn('[Bolt Gateway] Failed to save settings:', e);
  }
  return cachedBoltConfig;
}

export async function getBoltAccessToken() {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt) {
    return cachedToken;
  }

  const config = await getBoltConfig();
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
  tokenExpiresAt = now + Math.max(30000, expiresInMs - 60000);
  return cachedToken;
}

export async function getBoltSandboxSession() {
  if (cachedSandboxUuid) return cachedSandboxUuid;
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

async function callBoltProxy(action, body = {}, opts = {}) {
  const config = await getBoltConfig();
  const environment = opts.environment || config.environment || 'production';
  const payload = {
    action,
    environment,
    ...(opts.sandboxUuid || cachedSandboxUuid ? { sandboxUuid: opts.sandboxUuid || cachedSandboxUuid } : {}),
    ...(config.clientId ? { clientId: config.clientId } : {}),
    ...(config.clientSecret ? { clientSecret: config.clientSecret } : {}),
    ...body,
  };

  const r = await fetch(BOLT_PROXY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(d.error || d.message || `Bolt proxy HTTP ${r.status}`);
    err.status = r.status;
    err.boltErrorCode = d.boltErrorCode || null;
    err.data = d;
    throw err;
  }
  if (d.sandboxUuid) {
    cachedSandboxUuid = d.sandboxUuid;
  }
  return d;
}

export async function estimateBoltRide({ stops, paymentMethods = ['cash'], deliveryMode = 'motorbike_first' }) {
  const config = await getBoltConfig();
  const token = await getBoltAccessToken();
  const isSandbox = config.environment !== 'production';
  const sandboxUuid = isSandbox ? await getBoltSandboxSession() : null;
  const endpoints = getBoltEndpoints(isSandbox, sandboxUuid);

  const effectiveStops = isSandbox
    ? [
        { lat: 59.424163, lng: 24.747337 },
        { lat: 59.433827, lng: 24.744215 },
      ]
    : stops.map((s) => ({ lat: Number(s.latitude ?? s.lat), lng: Number(s.longitude ?? s.lng) }));

  const res = await fetch(endpoints.estimationUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      stops: effectiveStops,
      payment_methods: paymentMethods,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Bolt Estimation Error (${res.status}): ${data.message || JSON.stringify(data)}`);
  }

  const { selected, matchedKind, tierOptions, fallbackOffer } = selectDeliveryCategory(data.categories, {
    isSandbox,
    deliveryMode,
  });

  const snappedStops =
    Array.isArray(data.stops) && data.stops.length === effectiveStops.length
      ? data.stops.map((s) => ({ lat: Number(s.lat ?? s.latitude), lng: Number(s.lng ?? s.longitude) }))
      : effectiveStops;

  const recommendedTier = tierOptions.motorbike
    ? 'motorbike'
    : tierOptions.parcelCar
      ? 'parcelCar'
      : tierOptions.passengerCar
        ? 'passengerCar'
        : null;

  if (String(deliveryMode).toLowerCase() === 'quote_all') {
    return {
      success: true,
      deliveryMode: 'quote_all',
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
      effectiveStops: snappedStops,
      sandboxUuid,
      isSandbox,
      raw: data,
    };
  }

  if (!selected || !selected.fareId) {
    const err = new Error(
      fallbackOffer
        ? `Requested vehicle unavailable. ${fallbackOffer.vehicleOptionName} is available for customer approval.`
        : 'No Bolt Send Motorbike or delivery vehicle is currently available near the pickup location. Please retry in a moment.'
    );
    err.status = 409;
    err.data = {
      code:
        String(deliveryMode).toLowerCase() === 'motorbike_only'
          ? 'MOTORBIKE_UNAVAILABLE'
          : String(deliveryMode).toLowerCase() === 'parcel_car_only'
            ? 'PARCEL_CAR_UNAVAILABLE'
            : 'NO_VEHICLE_AVAILABLE',
      fallbackOffer,
      tierOptions,
      recommendedTier,
      isSandbox,
    };
    throw err;
  }

  return {
    success: true,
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
    effectiveStops: snappedStops,
    sandboxUuid,
    isSandbox,
    raw: data,
  };
}

/**
 * Fetch live 3-tier Bolt checkout pricing (Send Motorbike, Bolt Send Parcel Car, Bolt Passenger Car)
 * with GETIT's dynamic delivery markup applied for transparent pre-payment display.
 */
export async function getLiveBoltCheckoutQuote({
  stops = [],
  storeLocation = null,
  deliveryLocation = null,
  markupPct = 10,
  paymentMethods = ['cash'],
} = {}) {
  const routeStops = buildBoltRouteStops(stops, storeLocation, deliveryLocation);
  let res = null;

  try {
    // Always request live Production NGN CASH quotes for customer checkout pricing
    res = await callBoltProxy(
      'estimate',
      {
        stops: routeStops,
        deliveryMode: 'quote_all',
        paymentMethods,
      },
      { environment: 'production' }
    );
  } catch (proxyErr) {
    const config = await getBoltConfig();
    if (!config.clientId || !config.clientSecret) {
      return { success: false, error: proxyErr?.message || 'Could not reach Bolt pricing service.' };
    }
    try {
      res = await estimateBoltRide({ stops: routeStops, deliveryMode: 'quote_all', paymentMethods });
    } catch (directErr) {
      return { success: false, error: directErr?.message || proxyErr?.message || 'Bolt quote failed.' };
    }
  }

  const isSandboxRes = Boolean(res?.isSandbox);
  if (isSandboxRes) {
    return {
      success: false,
      isSandbox: true,
      error: 'Bolt returned a sandbox (EUR) quote instead of live Abuja NGN pricing.',
    };
  }

  const rawTiers = res?.tierOptions || {};
  const motorbike = applyMarkupToTierOption(rawTiers.motorbike || null, markupPct, { isSandbox: isSandboxRes });
  const parcelCar = applyMarkupToTierOption(rawTiers.parcelCar || null, markupPct, { isSandbox: isSandboxRes });
  const passengerCar = applyMarkupToTierOption(rawTiers.passengerCar || null, markupPct, { isSandbox: isSandboxRes });
  const recommendedTier = motorbike ? 'motorbike' : parcelCar ? 'parcelCar' : passengerCar ? 'passengerCar' : null;
  const fallbackOffer = !motorbike ? (parcelCar || passengerCar || null) : null;

  return {
    success: true,
    isSandbox: false,
    paymentMethod: res?.paymentMethod || paymentMethods[0] || 'cash',
    motorbike,
    parcelCar,
    passengerCar,
    recommendedTier,
    fallbackOffer,
    effectiveStops: res?.effectiveStops || routeStops,
    fetchedAt: Date.now(),
  };
}

export async function createBoltRide({
  fareId,
  customerName = 'GETIT Customer',
  customerPhone = '+2348032941194',
  stops,
  note = 'GETIT Abuja Motorbike Delivery',
}) {
  const config = await getBoltConfig();
  const token = await getBoltAccessToken();
  const isSandbox = config.environment !== 'production';
  const sandboxUuid = isSandbox ? await getBoltSandboxSession() : null;
  const endpoints = getBoltEndpoints(isSandbox, sandboxUuid);

  const effectiveStops = isSandbox
    ? [
        { lat: 59.424163, lng: 24.747337 },
        { lat: 59.433827, lng: 24.744215 },
      ]
    : stops.map((s) => ({ lat: Number(s.latitude ?? s.lat), lng: Number(s.longitude ?? s.lng) }));

  const res = await fetch(endpoints.createUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fare_id: fareId,
      user: {
        name: String(customerName || 'GETIT Customer').trim().slice(0, 80),
        phone: normalizeE164Phone(customerPhone),
      },
      stops: effectiveStops,
      note_to_driver: String(note || 'GETIT Abuja Motorbike Delivery').trim().slice(0, 500),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Bolt Create Ride Error (${res.status}): ${data.message || JSON.stringify(data)}`);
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

  return {
    success: true,
    rideId: data.ride_id,
    sandboxUuid,
    isSandbox,
  };
}

export async function getBoltRideDetails(rideId, opts = {}) {
  try {
    return await callBoltProxy('details', { rideId }, opts);
  } catch (proxyErr) {
    const config = await getBoltConfig();
    if (!config.clientId || !config.clientSecret) throw proxyErr;
    const token = await getBoltAccessToken();
    const isSandbox = (opts.environment || config.environment) !== 'production';
    const sandboxUuid = isSandbox ? opts.sandboxUuid || (await getBoltSandboxSession()) : null;
    const endpoints = getBoltEndpoints(isSandbox, sandboxUuid);

    const res = await fetch(endpoints.detailsUrl(rideId), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`Bolt Details Error (${res.status}): ${data.message || JSON.stringify(data)}`);
    }
    return { ...data, sandboxUuid, isSandbox };
  }
}

export function parseBoltDetails(details, { vehicleOptionName = 'Send Motorbike', isSandbox = false } = {}) {
  const state = String(details?.state || 'SEARCHING').toUpperCase();
  const v = details?.vehicle || null;
  const hasRealDriver = Boolean(v && (v.driver_name || v.driver_phone || v.car_reg_number));
  const lowerOpt = String(vehicleOptionName || '').toLowerCase();
  const isMotorbike = !lowerOpt || lowerOpt.includes('motorbike') || lowerOpt.includes('bike') || lowerOpt.includes('moto');
  const vehicleAvatar = isMotorbike ? '🏍️' : '🚗';

  const vehicleDesc = hasRealDriver
    ? [v.car_make, v.car_model].filter(Boolean).join(' ') || vehicleOptionName
    : vehicleOptionName;

  const etaMinutes =
    details?.eta_to_client !== null && details?.eta_to_client !== undefined
      ? Math.max(1, Math.round(Number(details.eta_to_client) / 60))
      : null;

  return {
    rideId: details?.ride_id,
    boltState: state,
    hasRealDriver,
    isSearchingDriver: state === 'SEARCHING' || !hasRealDriver,
    isTerminal: BOLT_TERMINAL_STATES.has(state),
    isCancellable: BOLT_CANCELLABLE_STATES.has(state),
    isSandbox: Boolean(details?.isSandbox ?? isSandbox),
    sandboxUuid: details?.sandboxUuid || null,
    trackingUrl: details?.tracking_url || null,
    etaSeconds: details?.eta_to_client ?? null,
    etaMinutes,
    rider: hasRealDriver
      ? {
          id: `bolt-${details?.ride_id}`,
          name: v.driver_name || 'Bolt Courier',
          phone: v.driver_phone || null,
          rating: '4.95',
          vehicle: vehicleDesc,
          plate: v.car_reg_number || null,
          avatar: vehicleAvatar,
          driverPicture: v.driver_picture || null,
        }
      : {
          id: `bolt-searching-${details?.ride_id || 'pending'}`,
          name: isMotorbike ? 'Searching for Bolt Motorbike...' : `Searching for ${vehicleOptionName}...`,
          phone: null,
          rating: null,
          vehicle: vehicleOptionName || 'Send Motorbike',
          plate: null,
          avatar: vehicleAvatar,
          driverPicture: null,
        },
    raw: details,
  };
}

/**
 * Poll Bolt live details (respect Bolt's 10s minimum interval!)
 */
export async function pollBoltRideDetails(rideId, opts = {}) {
  const details = await getBoltRideDetails(rideId, opts);
  return parseBoltDetails(details, opts);
}

/**
 * Poll Bolt live GPS coordinates (active rides only; Bolt allows up to 1s, we poll ~4s)
 */
export async function getBoltRideLocation(rideId, opts = {}) {
  let data;
  try {
    data = await callBoltProxy('location', { rideId }, opts);
  } catch (proxyErr) {
    if (proxyErr?.boltErrorCode) {
      return { success: false, boltErrorCode: proxyErr.boltErrorCode, error: proxyErr.message };
    }
    const config = await getBoltConfig();
    if (!config.clientId || !config.clientSecret) {
      return { success: false, error: proxyErr.message };
    }
    const token = await getBoltAccessToken();
    const isSandbox = (opts.environment || config.environment) !== 'production';
    const sandboxUuid = isSandbox ? opts.sandboxUuid || (await getBoltSandboxSession()) : null;
    const endpoints = getBoltEndpoints(isSandbox, sandboxUuid);
    const res = await fetch(endpoints.locationUrl(rideId), {
      headers: { Authorization: `Bearer ${token}` },
    });
    data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        boltErrorCode: data.message || data.code || null,
        error: data.message || `Location HTTP ${res.status}`,
      };
    }
  }

  const lat = Number(data?.lat ?? data?.latitude ?? data?.location?.lat);
  const lng = Number(data?.lng ?? data?.longitude ?? data?.location?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { success: false, error: 'Driver location unavailable yet', raw: data };
  }
  return {
    success: true,
    latitude: lat,
    longitude: lng,
    bearing: Number.isFinite(Number(data?.bearing)) ? Number(data.bearing) : null,
    raw: data,
  };
}

export async function getBoltCancellationFee(rideId, opts = {}) {
  try {
    return await callBoltProxy('cancellation_fee', { rideId }, opts);
  } catch (proxyErr) {
    const config = await getBoltConfig();
    if (!config.clientId || !config.clientSecret) throw proxyErr;
    const token = await getBoltAccessToken();
    const isSandbox = (opts.environment || config.environment) !== 'production';
    const sandboxUuid = isSandbox ? opts.sandboxUuid || (await getBoltSandboxSession()) : null;
    const endpoints = getBoltEndpoints(isSandbox, sandboxUuid);
    const res = await fetch(endpoints.cancellationFeeUrl(rideId), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Cancellation fee HTTP ${res.status}`);
    return { success: true, ...data };
  }
}

export async function cancelBoltRide(rideId, _reason = null, opts = {}) {
  try {
    return await callBoltProxy('cancel', { rideId }, opts);
  } catch (proxyErr) {
    const config = await getBoltConfig();
    if (!config.clientId || !config.clientSecret) throw proxyErr;
    const token = await getBoltAccessToken();
    const isSandbox = (opts.environment || config.environment) !== 'production';
    const sandboxUuid = isSandbox ? opts.sandboxUuid || (await getBoltSandboxSession()) : null;
    const endpoints = getBoltEndpoints(isSandbox, sandboxUuid);
    const res = await fetch(endpoints.cancelUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ride_id: Number(rideId) }),
    });
    const rawText = await res.text().catch(() => '');
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { rawText };
    }
    return { success: res.ok, status: res.status, boltErrorCode: data.message || null, data };
  }
}

export async function getBoltRideReceipt(rideId, opts = {}) {
  try {
    return await callBoltProxy('receipt', { rideId }, opts);
  } catch (proxyErr) {
    const config = await getBoltConfig();
    if (!config.clientId || !config.clientSecret) throw proxyErr;
    const token = await getBoltAccessToken();
    const isSandbox = (opts.environment || config.environment) !== 'production';
    const sandboxUuid = isSandbox ? opts.sandboxUuid || (await getBoltSandboxSession()) : null;
    const endpoints = getBoltEndpoints(isSandbox, sandboxUuid);
    const res = await fetch(endpoints.receiptUrl(rideId), {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Receipt HTTP ${res.status}`);
    return { success: true, ...data };
  }
}

export async function advanceBoltSandboxState(rideId, nextState = 'ARRIVED_AT_CLIENT') {
  try {
    return await callBoltProxy('advance_state', { rideId, nextState }, { environment: 'sandbox' });
  } catch {
    const token = await getBoltAccessToken();
    const sandboxUuid = await getBoltSandboxSession();
    const endpoints = getBoltEndpoints(true, sandboxUuid);
    const res = await fetch(endpoints.controlStateUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ride_id: Number(rideId), ride_state: nextState }),
    });
    const data = await res.json().catch(() => ({}));
    return { success: res.ok, status: res.status, nextState, data };
  }
}

/**
 * Standard simulated fallback riders (used ONLY in Sandbox/offline simulation)
 */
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

/**
 * UNIFIED LIVE BOLT MOTORBIKE DISPATCH FOR ORDERS
 * - In Production: dispatches real Bolt Send Motorbike (never passenger taxi, never fake fallback!).
 *   Returns real SEARCHING state immediately so mobile/App.js polls live details + GPS until assigned & completed.
 * - In Sandbox: uses Bolt Sandbox with fallback simulator if offline.
 */
export async function requestBoltDelivery({
  orderId,
  stops = [],
  storeLocation,
  deliveryLocation,
  customerName = 'GETIT Customer',
  customerPhone = '+2348032941194',
  shopName = '',
  shopPhone = '',
  deliveryNote = '',
  deliveryMode = 'motorbike_only',
  paymentMethods = ['cash'],
}) {
  const config = await getBoltConfig();
  const isProdTarget = config.environment === 'production';

  const routeStops = buildBoltRouteStops(stops, storeLocation, deliveryLocation);
  const formattedCustomerPhone = normalizeE164Phone(customerPhone, '+2348032941194');
  const formattedShopPhone = shopPhone ? normalizeE164Phone(shopPhone, '') : '';
  const isPassengerFallbackApproved = String(deliveryMode).toLowerCase() === 'passenger_car_approved';
  const isCashTrip = !Array.isArray(paymentMethods) || paymentMethods.includes('cash');

  const noteParts = [
    isPassengerFallbackApproved ? 'PARCEL DELIVERY ONLY (NO PASSENGER)' : null,
    isCashTrip ? 'CASH DELIVERY - Collect Bolt fare from customer on arrival' : null,
    `GETIT Delivery #${orderId}`,
    shopName ? `PICKUP: ${shopName}${formattedShopPhone ? ` (${formattedShopPhone})` : ''}` : null,
    `DROPOFF: ${customerName} (${formattedCustomerPhone})`,
    deliveryNote ? `Note: ${deliveryNote}` : null,
  ].filter(Boolean);
  const noteToDriver = noteParts.join(' | ').slice(0, 500);

  let lastErrorMessage = '';
  let fallbackResponseData = null;

  if (config.isLiveActive) {
    try {
      let est = null;
      let booked = null;
      let details = null;
      let usedProxy = false;

      // 1. Try unified GETIT Vercel proxy first
      try {
        est = await callBoltProxy('estimate', {
          stops: routeStops,
          deliveryMode,
          paymentMethods,
        });
        if (est?.fareId) {
          booked = await callBoltProxy('create', {
            fareId: est.fareId,
            sandboxUuid: est.sandboxUuid,
            customerName,
            customerPhone: formattedCustomerPhone,
            stops: est.effectiveStops || routeStops,
            note: noteToDriver,
          });
          details = await callBoltProxy('details', {
            rideId: booked.rideId,
            sandboxUuid: booked.sandboxUuid || est.sandboxUuid,
          });
          usedProxy = true;
        }
      } catch (proxyErr) {
        lastErrorMessage = proxyErr?.message || String(proxyErr);
        console.warn('[Bolt Dispatch] Proxy error:', lastErrorMessage);
        if (proxyErr?.status === 409 && proxyErr?.data?.fallbackOffer) {
          fallbackResponseData = proxyErr.data;
          throw proxyErr;
        }
        // If proxy explicitly returned a Bolt business error (e.g. 409 no motorbike available, 400 invalid stops/phone),
        // do NOT mask it by retrying with direct fallback if it's a definitive Bolt availability error
        if (proxyErr?.status === 409 || proxyErr?.status === 400 || proxyErr?.status === 422) {
          throw proxyErr;
        }
      }

      // 2. Direct Bolt OAuth fallback only if proxy was unreachable and local credentials exist
      if (!usedProxy && config.clientId && config.clientSecret) {
        est = await estimateBoltRide({ stops: routeStops, deliveryMode, paymentMethods });
        if (est?.fareId) {
          booked = await createBoltRide({
            fareId: est.fareId,
            customerName,
            customerPhone: formattedCustomerPhone,
            stops: est.effectiveStops || routeStops,
            note: noteToDriver,
          });
          details = await getBoltRideDetails(booked.rideId, {
            sandboxUuid: booked.sandboxUuid || est.sandboxUuid,
          });
        }
      }

      if (booked?.rideId) {
        const parsed = parseBoltDetails(details || { ride_id: booked.rideId, state: 'SEARCHING' }, {
          vehicleOptionName: est?.vehicleOptionName || 'Send Motorbike',
          isSandbox: Boolean(booked.isSandbox),
        });

        const estEtaMin =
          parsed.etaMinutes || (est?.etaSeconds ? Math.max(1, Math.round(Number(est.etaSeconds) / 60)) : null);

        return {
          success: true,
          provider: 'bolt-api',
          boltOrderId: `BOLT-${booked.rideId}`,
          rideId: booked.rideId,
          trackingCode: `BOLT-${booked.rideId}`,
          boltState: parsed.boltState,
          status: parsed.boltState,
          hasRealDriver: parsed.hasRealDriver,
          isSearchingDriver: parsed.isSearchingDriver,
          isCancellable: parsed.isCancellable,
          isTerminal: parsed.isTerminal,
          trackingUrl: parsed.trackingUrl,
          sandboxUuid: booked.sandboxUuid || est?.sandboxUuid || null,
          isSandbox: Boolean(booked.isSandbox),
          vehicleOptionName: est?.vehicleOptionName || 'Send Motorbike',
          vehicleOptionType: est?.vehicleOptionType || 'delivery_motorbike',
          matchedKind: est?.matchedKind || 'delivery_motorbike',
          paymentMethod: est?.paymentMethod || (isCashTrip ? 'cash' : 'business'),
          rawBoltAmount: est?.rawAmount || extractNumericPrice(est?.price) || null,
          estimatedPrice: est?.price?.amount || null,
          etaMinutes: estEtaMin,
          rider: parsed.rider,
          effectiveStops: est?.effectiveStops || routeStops,
          currentLocation: {
            latitude: Number(routeStops[0].lat),
            longitude: Number(routeStops[0].lng),
          },
        };
      }
    } catch (err) {
      lastErrorMessage = err?.message || 'Bolt live dispatch failed';
      if (!fallbackResponseData && err?.status === 409 && err?.data?.fallbackOffer) {
        fallbackResponseData = err.data;
      }
      console.warn('[Bolt Dispatch] Live dispatch error:', lastErrorMessage);
    }
  }

  // If a fallback vehicle (Bolt Send Parcel Car -> or Passenger Car if Parcel Car is also unavailable)
  // is available, return a structured fallback prompt for explicit customer approval!
  if (isProdTarget && fallbackResponseData?.fallbackOffer) {
    return {
      success: false,
      provider: 'bolt-fallback-needed',
      code: fallbackResponseData.code || 'MOTORBIKE_UNAVAILABLE',
      fallbackOffer: fallbackResponseData.fallbackOffer,
      tierOptions: fallbackResponseData.tierOptions || null,
      isSandbox: false,
      error: lastErrorMessage,
    };
  }

  // In PRODUCTION mode, NEVER silently pretend a fake rider was dispatched!
  if (isProdTarget) {
    return {
      success: false,
      provider: 'bolt-api-error',
      isSandbox: false,
      error: lastErrorMessage || 'Could not book a live Bolt Motorbike right now. Please tap Retry.',
    };
  }

  // Sandbox/offline simulation fallback only when explicitly in sandbox mode
  const assignedRider = SAMPLE_BOLT_RIDERS[Math.floor(Math.random() * SAMPLE_BOLT_RIDERS.length)];
  const trackingCode = `BOLT-${Math.floor(100000 + Math.random() * 900000)}`;
  return {
    success: true,
    provider: 'bolt-simulator',
    boltOrderId: trackingCode,
    trackingCode,
    boltState: 'DRIVER_ON_ROUTE_TO_CLIENT',
    status: 'RIDER_ASSIGNED',
    hasRealDriver: false,
    isSearchingDriver: false,
    isSandbox: true,
    rider: assignedRider,
    etaMinutes: 12,
    currentLocation: {
      latitude: Number(routeStops[0].lat),
      longitude: Number(routeStops[0].lng),
    },
  };
}
