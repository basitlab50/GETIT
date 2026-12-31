import { supabase } from '../lib/supabase.js';
import { generatePartnerCode, extractStateCode } from '../utils/referralCodeUtils.js';

/**
 * =========================================================================
 * GETIT UNIFIED PARTNER INVITE, EMAIL-OTP ACTIVATION, 2FA LOGIN & RESET
 * =========================================================================
 * Supports:
 * 1. HQ Admin & Regional Manager single-use expiring Invite Links (/activate?token=...)
 * 2. Registered Email Lookup + Email OTP Verification -> Auto-pull saved profile
 *    from `staff_enrollment` / Invite -> Confirm State & Address -> Set Password
 *    -> Auto-generate MG-<STATE>-### / AG-<STATE>-### ID -> Save to `staff_accounts`
 * 3. Mandatory 6-digit Email OTP 2FA on Login for EVERYONE (HQ, Staff, Managers, Agents)
 * 4. Email OTP Forgot Password Reset updating Supabase `staff_accounts` live
 */

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const INVITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Safe HQ fallback inbox ONLY for legacy placeholder @getit.ng accounts so HQ CEO is never locked out
const HQ_VERIFIED_FALLBACK_INBOXES = ['admin@getitng.com', 'basitlab50@gmail.com'];

export const NIGERIA_STATES = [
  'FCT Abuja',
  'Lagos',
  'Rivers (Port Harcourt)',
  'Oyo (Ibadan)',
  'Kano',
  'Kaduna',
  'Enugu',
  'Anambra',
  'Delta',
  'Ogun',
  'Edo',
  'Kwara',
  'Plateau',
  'Abia',
  'Imo',
  'Akwa Ibom',
  'Cross River',
  'Osun',
  'Ondo',
  'Ekiti',
  'Kogi',
  'Niger',
  'Nasarawa',
  'Benue',
  'Bauchi',
  'Borno',
  'Katsina',
  'Gombe',
  'Adamawa',
  'Sokoto',
  'Kebbi',
  'Zamfara',
  'Jigawa',
  'Yobe',
  'Taraba',
  'Bayelsa',
  'Ebonyi',
];

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateSecureToken(bytesLen = 18) {
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const arr = new Uint8Array(bytesLen);
      crypto.getRandomValues(arr);
      return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

function generateSixDigitOtp() {
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return String(100000 + (arr[0] % 900000));
    }
  } catch {}
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function maskEmailAddress(email) {
  const clean = String(email || '').trim().toLowerCase();
  const parts = clean.split('@');
  if (parts.length !== 2) return clean;
  const local = parts[0];
  const domain = parts[1];
  const shown = local.length <= 2 ? local.charAt(0) : `${local.slice(0, 2)}***${local.slice(-1)}`;
  return `${shown}@${domain}`;
}

export function resolveAccountOtpRecipients(account) {
  const rawEmail = String(account?.email || '').trim().toLowerCase();
  const staffIdUp = String(account?.staffId || account?.staff_id || '').toUpperCase();
  const isLegacyPlaceholder = !rawEmail || rawEmail.endsWith('@getit.ng') || rawEmail.includes('example.com');

  if (isLegacyPlaceholder) {
    if (staffIdUp === 'GET-001') {
      return {
        to: HQ_VERIFIED_FALLBACK_INBOXES,
        displayEmail: 'admin@getitng.com',
        isFallbackRouted: true,
      };
    }
    return {
      to: ['admin@getitng.com'],
      displayEmail: 'admin@getitng.com',
      isFallbackRouted: true,
    };
  }

  return {
    to: [rawEmail],
    displayEmail: rawEmail,
    isFallbackRouted: false,
  };
}

/**
 * Sends transactional email via server-side /api/send-email endpoint (zero client secrets).
 */
async function dispatchEmailViaRelay({ to, subject, html, from = 'GETIT Security & Access <careers@getitng.com>' }) {
  const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
  if (recipients.length === 0) {
    throw new Error('No valid email recipient specified.');
  }

  const endpoints = ['/api/send-email', 'https://admin.getitng.com/api/send-email'];
  let lastError = 'Email delivery service unavailable';

  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: recipients, subject, html }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.id || data.routedToSandboxOwner)) {
        return {
          sent: true,
          id: data.id || null,
          routedToSandboxOwner: data.routedToSandboxOwner || null,
        };
      }
      lastError = data?.error || data?.message || `HTTP ${res.status}`;
    } catch (err) {
      lastError = err?.message || 'Network error reaching email relay';
    }
  }

  throw new Error(`Could not send email right now (${lastError}). Please try again in a moment.`);
}

function parseJsonSafe(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Persists a 6-digit OTP record in Supabase `audit_logs` (10-minute TTL)
 */
async function storeOtpChallenge({ email, purpose, code, meta = {} }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const challengeId = `otp-${purpose.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = Date.now();
  const payload = {
    challengeId,
    email: cleanEmail,
    purpose, // 'ACTIVATE' | 'LOGIN' | 'RESET_PASSWORD'
    code: String(code),
    expiresAt: now + OTP_EXPIRY_MS,
    createdAt: new Date(now).toISOString(),
    meta,
  };

  const { error } = await supabase.from('audit_logs').insert({
    id: challengeId,
    action: 'AUTH_OTP_CODE',
    user_identifier: `${purpose}:${cleanEmail}`,
    payload: JSON.stringify(payload),
    created_at: payload.createdAt,
  });

  if (error) {
    throw new Error(`Failed to store security OTP challenge: ${error.message}`);
  }
  return payload;
}

/**
 * Verifies a 6-digit OTP against Supabase `audit_logs` and marks it consumed
 */
async function verifyOtpChallenge({ email, purpose, code }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(code || '').replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    throw new Error('Please enter the 6-digit verification code sent to your email.');
  }

  const identifierKey = `${purpose}:${cleanEmail}`;
  const { data: otpRows, error } = await supabase
    .from('audit_logs')
    .select('*')
    .eq('action', 'AUTH_OTP_CODE')
    .eq('user_identifier', identifierKey)
    .order('created_at', { ascending: false })
    .limit(5);

  if (error) {
    throw new Error(`Verification lookup failed: ${error.message}`);
  }
  if (!Array.isArray(otpRows) || otpRows.length === 0) {
    throw new Error('No active verification code found. Please request a new code.');
  }

  const latest = parseJsonSafe(otpRows[0].payload);
  if (!latest || !latest.challengeId) {
    throw new Error('Invalid verification session. Please request a new code.');
  }

  // Check if already consumed
  const { data: usedRows } = await supabase
    .from('audit_logs')
    .select('id')
    .eq('action', 'AUTH_OTP_USED')
    .eq('user_identifier', latest.challengeId)
    .limit(1);

  if (Array.isArray(usedRows) && usedRows.length > 0) {
    throw new Error('This verification code has already been used. Please request a fresh code.');
  }

  if (Date.now() > Number(latest.expiresAt || 0)) {
    throw new Error('This verification code has expired (10-minute limit). Please request a new code.');
  }

  if (String(latest.code) !== cleanCode) {
    throw new Error('Incorrect 6-digit verification code. Please check your email and try again.');
  }

  // Mark consumed so OTP cannot be replayed
  await supabase.from('audit_logs').insert({
    id: `otp-used-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: 'AUTH_OTP_USED',
    user_identifier: latest.challengeId,
    payload: JSON.stringify({ challengeId: latest.challengeId, usedAt: new Date().toISOString() }),
    created_at: new Date().toISOString(),
  });

  return latest;
}

// =========================================================================
// 1. PARTNER INVITES (HQ Admin & Regional Managers -> Email + Link)
// =========================================================================

export async function createPartnerInvite({
  role = 'MANAGER', // 'MANAGER' | 'AGENT' | 'STAFF'
  email,
  fullName = '',
  phone = '',
  stateOrTerritory = 'FCT Abuja',
  assignedDistricts = '',
  managerStaffId = null,
  managerName = null,
  enrollmentId = null,
  position = '',
  department = '',
  invitedBy = 'GETIT HQ',
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address for this invite.');
  }

  const normalizedRole = String(role || 'MANAGER').toUpperCase();
  const token = generateSecureToken(18);
  const inviteId = `inv-partner-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = Date.now();
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://admin.getitng.com';
  const inviteUrl = `${origin}/activate?token=${token}`;

  const inviteRecord = {
    id: inviteId,
    token,
    role: normalizedRole,
    email: cleanEmail,
    fullName: String(fullName || '').trim(),
    phone: String(phone || '').trim(),
    stateOrTerritory: String(stateOrTerritory || 'FCT Abuja').trim(),
    assignedDistricts: String(assignedDistricts || '').trim(),
    managerStaffId: managerStaffId || null,
    managerName: managerName || null,
    enrollmentId: enrollmentId || null,
    position:
      position ||
      (normalizedRole === 'MANAGER'
        ? `Regional Operations Manager (${stateOrTerritory || 'Abuja'})`
        : normalizedRole === 'AGENT'
        ? 'Field Acquisition Agent'
        : 'Operations Staff'),
    department:
      department ||
      (normalizedRole === 'MANAGER'
        ? 'Regional Operations'
        : normalizedRole === 'AGENT'
        ? 'Field Operations'
        : 'Operations'),
    invitedBy,
    inviteUrl,
    expiresAt: now + INVITE_EXPIRY_MS,
    createdAt: new Date(now).toISOString(),
  };

  const { error } = await supabase.from('audit_logs').insert({
    id: inviteId,
    action: 'PARTNER_INVITE',
    user_identifier: cleanEmail,
    payload: JSON.stringify(inviteRecord),
    created_at: inviteRecord.createdAt,
  });

  if (error) {
    throw new Error(`Could not save invite in Supabase: ${error.message}`);
  }

  const roleLabel =
    normalizedRole === 'MANAGER'
      ? 'Regional Operations Manager'
      : normalizedRole === 'AGENT'
      ? 'Field Acquisition Agent'
      : 'GETIT Staff Member';

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', -apple-system, sans-serif; background: #FBF8F3; padding: 28px; color: #0F172A;">
      <div style="max-width: 600px; margin: 0 auto; background: #FFFFFF; border-radius: 18px; border: 1px solid #E6E0D4; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #04382B 0%, #064E3B 55%, #056B4B 100%); padding: 26px 28px; color: #FFFFFF;">
          <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #F3D992; text-transform: uppercase;">
            GETIT Official Account Invitation
          </div>
          <h1 style="margin: 8px 0 0; font-size: 22px; font-weight: 800; color: #FFFFFF;">
            Activate Your ${escapeHtml(roleLabel)} Account
          </h1>
        </div>
        <div style="padding: 26px 28px; font-size: 14.5px; line-height: 1.65; color: #334155;">
          <p style="margin: 0 0 14px;">Hello <strong>${escapeHtml(inviteRecord.fullName || 'Partner')}</strong>,</p>
          <p style="margin: 0 0 16px;">
            You have been invited by <strong>${escapeHtml(invitedBy)}</strong> to create and activate your official <strong>GETIT ${escapeHtml(roleLabel)}</strong> account for <strong>${escapeHtml(inviteRecord.stateOrTerritory)}</strong>.
          </p>
          <div style="background: #FBF8F3; border: 1px solid #E8D5A3; border-radius: 12px; padding: 16px; margin-bottom: 20px; font-size: 13.5px; color: #064E3B;">
            <div><strong>Assigned Role:</strong> ${escapeHtml(roleLabel)}</div>
            <div style="margin-top: 5px;"><strong>Territory / State:</strong> ${escapeHtml(inviteRecord.stateOrTerritory)}</div>
            ${inviteRecord.managerName ? `<div style="margin-top: 5px;"><strong>Reporting Manager:</strong> ${escapeHtml(inviteRecord.managerName)} (${escapeHtml(inviteRecord.managerStaffId)})</div>` : ''}
            <div style="margin-top: 5px;"><strong>Registered Email:</strong> ${escapeHtml(cleanEmail)}</div>
          </div>
          <p style="margin: 0 0 20px;">
            Click the button below, verify your email with a 6-digit OTP code, confirm your details, and set your password. Your official GETIT Partner ID (e.g. <code>${normalizedRole === 'MANAGER' ? 'MG-ABJ-XXX' : normalizedRole === 'AGENT' ? 'AG-ABJ-XXX' : 'GET-XXX'}</code>) will be generated automatically.
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <a href="${inviteUrl}" target="_blank" rel="noreferrer" style="display: inline-block; background: linear-gradient(135deg, #064E3B 0%, #056B4B 100%); color: #FFFFFF; font-weight: 800; font-size: 14.5px; padding: 14px 28px; border-radius: 12px; text-decoration: none;">
              Create &amp; Activate My GETIT Account →
            </a>
          </div>
          <p style="font-size: 12px; color: #64748B; word-break: break-all;">
            Or copy and open this link on your phone:<br/>
            <a href="${inviteUrl}" style="color: #064E3B;">${inviteUrl}</a>
          </p>
          <p style="font-size: 11.5px; color: #94A3B8; margin: 16px 0 0;">
            This private activation link is single-use and valid for 7 days. Do not share it with anyone else.
          </p>
        </div>
      </div>
    </div>
  `;

  let emailResult = { sent: false };
  try {
    emailResult = await dispatchEmailViaRelay({
      to: [cleanEmail],
      subject: `Action Required: Activate Your GETIT ${roleLabel} Account`,
      html,
    });
  } catch (err) {
    emailResult = { sent: false, error: err?.message };
  }

  return {
    invite: inviteRecord,
    inviteUrl,
    emailSent: Boolean(emailResult.sent),
    emailError: emailResult.error || null,
  };
}

export async function fetchPartnerInvites() {
  const [{ data: invites }, { data: usedLogs }] = await Promise.all([
    supabase
      .from('audit_logs')
      .select('*')
      .eq('action', 'PARTNER_INVITE')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('audit_logs')
      .select('*')
      .eq('action', 'PARTNER_INVITE_USED')
      .order('created_at', { ascending: false })
      .limit(300),
  ]);

  const usedTokenSet = new Set();
  const usedByEmail = new Map();
  (usedLogs || []).forEach((row) => {
    const p = parseJsonSafe(row.payload);
    if (p?.token) usedTokenSet.add(p.token);
    if (p?.inviteId) usedTokenSet.add(p.inviteId);
    if (p?.email && p?.assignedStaffId) usedByEmail.set(p.email.toLowerCase(), p.assignedStaffId);
  });

  return (invites || [])
    .map((row) => parseJsonSafe(row.payload))
    .filter(Boolean)
    .map((inv) => ({
      ...inv,
      isUsed: usedTokenSet.has(inv.token) || usedTokenSet.has(inv.id),
      isExpired: Date.now() > Number(inv.expiresAt || 0),
      activatedStaffId: usedByEmail.get(String(inv.email || '').toLowerCase()) || null,
    }));
}

export async function validateInviteToken(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) return null;
  const invites = await fetchPartnerInvites();
  const matched = invites.find((i) => i.token === cleanToken) || null;
  if (!matched) {
    throw new Error('This activation link is invalid or could not be found. Please request a fresh invite from GETIT HQ.');
  }
  if (matched.isUsed) {
    throw new Error('This activation link has already been used. Please sign in on the Login page or use Forgot Password.');
  }
  if (matched.isExpired) {
    throw new Error('This activation link has expired. Please ask GETIT HQ or your Regional Manager to send a fresh invite.');
  }
  return matched;
}

// =========================================================================
// 2. REGISTERED EMAIL LOOKUP + OTP VERIFICATION + ACCOUNT ACTIVATION
// =========================================================================

async function findEligibleOnboardingSource({ email, token }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }

  // 0. Ensure no active account already exists for this email in staff_accounts
  const { data: existingStaff } = await supabase
    .from('staff_accounts')
    .select('staff_id, status, email')
    .ilike('email', cleanEmail)
    .limit(5);

  const activeExisting = (existingStaff || []).find(
    (s) => String(s.status || 'active').toLowerCase() !== 'deleted'
  );
  if (activeExisting) {
    throw new Error(
      `An account (${activeExisting.staff_id}) is already active for ${cleanEmail}. Please go to the Login page to sign in, or use Forgot Password.`
    );
  }

  // 1. Check matching unused Invite (by token or by email)
  const invites = await fetchPartnerInvites();
  let matchedInvite = null;
  if (token) {
    matchedInvite = invites.find((i) => i.token === token && !i.isUsed && !i.isExpired) || null;
    if (!matchedInvite) {
      throw new Error('This invite link is invalid, expired, or already used.');
    }
    if (matchedInvite.email && matchedInvite.email.toLowerCase() !== cleanEmail) {
      throw new Error(
        `This private invite link was issued specifically for ${maskEmailAddress(matchedInvite.email)}. Please enter the email address that received this invite.`
      );
    }
  } else {
    matchedInvite = invites.find((i) => i.email.toLowerCase() === cleanEmail && !i.isUsed && !i.isExpired) || null;
  }

  // 2. Also search `staff_enrollment` for matching registered details (Full Name, Phone, State & City!)
  let matchedEnrollment = null;
  try {
    const { data: enrollRows } = await supabase
      .from('staff_enrollment')
      .select('*')
      .ilike('email', cleanEmail)
      .order('created_at', { ascending: false })
      .limit(3);

    if (Array.isArray(enrollRows) && enrollRows.length > 0) {
      // Prefer approved/shortlisted record; if invited explicitly, allow matching enrollment details
      matchedEnrollment =
        enrollRows.find((r) => ['SHORTLISTED', 'APPROVED_ONBOARDED'].includes(String(r.status || '').toUpperCase())) ||
        (matchedInvite ? enrollRows[0] : null);
    }
  } catch (err) {
    console.warn('[Onboarding] Enrollment lookup notice:', err?.message);
  }

  if (!matchedInvite && !matchedEnrollment) {
    throw new Error(
      'We could not find an approved invitation or shortlisted registration for this email. Please use the exact email invited by GETIT HQ or your Regional Manager.'
    );
  }

  return { matchedInvite, matchedEnrollment };
}

/**
 * Step 1 of Activation: Verify eligibility silently & email a 6-digit OTP
 * (NEVER reveals personal details before OTP verification!)
 */
export async function requestActivationOtp({ email, token = '' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const { matchedInvite, matchedEnrollment } = await findEligibleOnboardingSource({ email: cleanEmail, token });

  const code = generateSixDigitOtp();
  await storeOtpChallenge({
    email: cleanEmail,
    purpose: 'ACTIVATE',
    code,
    meta: {
      token: matchedInvite?.token || token || null,
      inviteId: matchedInvite?.id || null,
      enrollmentId: matchedEnrollment?.id || null,
    },
  });

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', -apple-system, sans-serif; background: #FBF8F3; padding: 28px;">
      <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 18px; border: 1px solid #E6E0D4; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #04382B 0%, #064E3B 100%); padding: 22px 24px; color: #FFFFFF;">
          <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #F3D992; text-transform: uppercase;">
            GETIT Account Verification
          </div>
          <h2 style="margin: 6px 0 0; font-size: 20px; color: #FFFFFF;">Confirm Your Registered Email</h2>
        </div>
        <div style="padding: 24px; color: #334155; font-size: 14px; line-height: 1.6;">
          <p style="margin: 0 0 14px;">Use the 6-digit verification code below to retrieve your registered GETIT profile and activate your account:</p>
          <div style="text-align: center; background: #ECF7F2; border: 2px dashed #056B4B; border-radius: 14px; padding: 18px; margin: 18px 0;">
            <span style="font-family: 'Outfit', monospace; font-size: 34px; font-weight: 900; letter-spacing: 0.25em; color: #064E3B;">${code}</span>
          </div>
          <p style="font-size: 12.5px; color: #64748B; margin: 0;">This code expires in <strong>10 minutes</strong>. If you did not request account activation on GETIT, please ignore this email.</p>
        </div>
      </div>
    </div>
  `;

  await dispatchEmailViaRelay({
    to: [cleanEmail],
    subject: `${code} is your GETIT Account Activation Code`,
    html,
  });

  return {
    success: true,
    maskedEmail: maskEmailAddress(cleanEmail),
  };
}

/**
 * Step 2 of Activation: Verify 6-digit OTP -> Safely pull all saved profile info from Supabase
 */
export async function verifyActivationOtpAndLookupProfile({ email, otpCode, token = '' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  await verifyOtpChallenge({ email: cleanEmail, purpose: 'ACTIVATE', code: otpCode });

  const { matchedInvite, matchedEnrollment } = await findEligibleOnboardingSource({ email: cleanEmail, token });

  const enrollPayload = parseJsonSafe(matchedEnrollment?.payload) || {};
  const stateAndCity = String(matchedEnrollment?.state_and_city || enrollPayload.stateAndCity || '').trim();
  const splitParts = stateAndCity.split(/\s*[—–,-]\s*/).filter(Boolean);

  const detectedState =
    enrollPayload.currentState ||
    matchedInvite?.stateOrTerritory ||
    splitParts[0] ||
    'FCT Abuja';
  const detectedCity =
    enrollPayload.currentCity ||
    matchedInvite?.assignedDistricts ||
    splitParts.slice(1).join(', ') ||
    '';

  const role = matchedInvite?.role || 'MANAGER';

  // Preview next automatic partner code (re-computed atomically at final save too)
  const { data: allStaffIds } = await supabase.from('staff_accounts').select('staff_id').limit(500);
  const existingCodes = (allStaffIds || []).map((r) => r.staff_id);
  const previewPartnerId =
    role === 'MANAGER'
      ? generatePartnerCode('MANAGER', detectedState, existingCodes)
      : role === 'AGENT'
      ? generatePartnerCode('AGENT', detectedState, existingCodes)
      : `GET-${String((allStaffIds || []).length + 11).padStart(3, '0')}`;

  return {
    verified: true,
    profile: {
      email: cleanEmail,
      fullName: matchedEnrollment?.full_name || matchedInvite?.fullName || '',
      phone: matchedEnrollment?.phone || matchedInvite?.phone || '',
      state: detectedState,
      city: detectedCity,
      address: enrollPayload.currentAddress || enrollPayload.address || '',
      role,
      managerStaffId: matchedInvite?.managerStaffId || null,
      managerName: matchedInvite?.managerName || null,
      position: matchedInvite?.position || '',
      department: matchedInvite?.department || '',
      enrollmentId: matchedEnrollment?.id || matchedInvite?.enrollmentId || null,
      enrollmentRef: matchedEnrollment?.application_ref || null,
      inviteId: matchedInvite?.id || null,
      inviteToken: matchedInvite?.token || token || null,
      previewPartnerId,
      pulledFromSystem: Boolean(matchedEnrollment),
    },
  };
}

/**
 * Step 3 of Activation: Save confirmed details + password + auto-generated ID into Supabase `staff_accounts`
 */
export async function completePartnerAccountActivation({
  email,
  fullName,
  phone,
  state,
  city = '',
  address = '',
  password,
  role = 'MANAGER',
  managerStaffId = null,
  managerName = null,
  position = '',
  department = '',
  enrollmentId = null,
  inviteId = null,
  inviteToken = null,
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(fullName || '').trim();
  const cleanPhone = String(phone || '').trim();
  const cleanState = String(state || 'FCT Abuja').trim();
  const cleanCity = String(city || '').trim();
  const cleanAddress = String(address || '').trim();
  const cleanPassword = String(password || '');

  if (cleanName.length < 2) throw new Error('Please confirm your full name.');
  if (cleanPhone.replace(/\D/g, '').length < 7) throw new Error('Please confirm a valid phone number.');
  if (!cleanState) throw new Error('Please select your State.');
  if (cleanAddress.length < 5) throw new Error('Please enter your residential or operational street address.');
  if (cleanPassword.length < 8) throw new Error('Password must be at least 8 characters long.');

  const normalizedRole = String(role || 'MANAGER').toUpperCase();
  const { data: existingRows } = await supabase.from('staff_accounts').select('staff_id, email, status').limit(500);
  const activeDup = (existingRows || []).find(
    (r) => String(r.email || '').toLowerCase() === cleanEmail && String(r.status || 'active').toLowerCase() !== 'deleted'
  );
  if (activeDup) {
    throw new Error(`Account ${activeDup.staff_id} already exists for this email. Please proceed to Login.`);
  }

  const existingCodes = (existingRows || []).map((r) => r.staff_id);
  const stateCode = extractStateCode(cleanState);
  let generatedStaffId = '';
  let roleTier = 'REGIONAL_MANAGER';
  let resolvedPosition = position;
  let resolvedDept = department;

  if (normalizedRole === 'MANAGER') {
    generatedStaffId = generatePartnerCode('MANAGER', cleanState, existingCodes);
    roleTier = 'REGIONAL_MANAGER';
    resolvedPosition = resolvedPosition || `Regional Operations Manager (${cleanState})`;
    resolvedDept = resolvedDept || 'Regional Operations';
  } else if (normalizedRole === 'AGENT') {
    generatedStaffId = generatePartnerCode('AGENT', cleanState, existingCodes);
    roleTier = 'FIELD_AGENT';
    resolvedPosition = resolvedPosition || 'Field Acquisition Agent';
    resolvedDept = resolvedDept || 'Field Operations';
  } else {
    let seq = Math.max(11, (existingRows || []).length + 1);
    generatedStaffId = `GET-${String(seq).padStart(3, '0')}`;
    while (existingCodes.some((c) => String(c || '').toUpperCase() === generatedStaffId)) {
      seq += 1;
      generatedStaffId = `GET-${String(seq).padStart(3, '0')}`;
    }
    roleTier = 'OPERATIONS';
    resolvedPosition = resolvedPosition || 'Operations Staff';
    resolvedDept = resolvedDept || 'Operations';
  }

  const territoryId = `NG-${stateCode}`;
  const assignedDistricts = cleanCity || cleanState;
  const nowIso = new Date().toISOString();

  const staffPayload = {
    id: `staff-${generatedStaffId}`,
    staffId: generatedStaffId,
    agentStaffId: normalizedRole === 'AGENT' ? generatedStaffId : undefined,
    fullName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    state: cleanState,
    city: cleanCity,
    address: cleanAddress,
    position: resolvedPosition,
    department: resolvedDept,
    roleTier,
    password: cleanPassword,
    managerStaffId: managerStaffId || null,
    managerId: managerStaffId || null,
    managerName: managerName || null,
    territoryId,
    territoryName: cleanState,
    assignedDistricts,
    monthlyTargetStores: normalizedRole === 'AGENT' ? 25 : 100,
    commissionPerStore: 5000,
    status: 'active',
    mfaEnabled: true,
    emailVerified: true,
    selfActivated: true,
    enrollmentId: enrollmentId || null,
    activatedAt: nowIso,
    territoryScope: {
      countries: ['NG'],
      states: [cleanState],
      districts: assignedDistricts ? assignedDistricts.split(',').map((d) => d.trim()).filter(Boolean) : [cleanState],
    },
  };

  const { error: insertErr } = await supabase.from('staff_accounts').upsert(
    {
      staff_id: generatedStaffId,
      full_name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      position: resolvedPosition,
      department: resolvedDept,
      role_tier: roleTier,
      password: cleanPassword,
      manager_staff_id: managerStaffId || null,
      status: 'active',
      permissions: {},
      territory_scope: staffPayload.territoryScope,
      access_summary: `${resolvedPosition} • ${cleanState}`,
      payload: staffPayload,
    },
    { onConflict: 'staff_id' }
  );

  if (insertErr) {
    throw new Error(`Could not save your new account to Supabase: ${insertErr.message}`);
  }

  // Mark invite consumed so the link cannot be reused
  if (inviteId || inviteToken) {
    await supabase.from('audit_logs').insert({
      id: `inv-used-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action: 'PARTNER_INVITE_USED',
      user_identifier: cleanEmail,
      payload: JSON.stringify({
        inviteId: inviteId || null,
        token: inviteToken || null,
        email: cleanEmail,
        assignedStaffId: generatedStaffId,
        usedAt: nowIso,
      }),
      created_at: nowIso,
    });
  }

  // Update staff_enrollment record with newly generated ID if applicable
  if (enrollmentId) {
    await supabase
      .from('staff_enrollment')
      .update({
        status: 'APPROVED_ONBOARDED',
        assigned_staff_id: generatedStaffId,
        reviewed_at: nowIso,
      })
      .eq('id', enrollmentId)
      .catch(() => {});
  }

  // Send welcome email with newly generated Partner ID
  const loginUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}/`
      : 'https://admin.getitng.com/';

  dispatchEmailViaRelay({
    to: [cleanEmail],
    subject: `Welcome to GETIT! Your Official ID is ${generatedStaffId}`,
    html: `
      <div style="font-family: 'Plus Jakarta Sans', -apple-system, sans-serif; background: #FBF8F3; padding: 28px;">
        <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border-radius: 18px; border: 1px solid #E6E0D4; overflow: hidden;">
          <div style="background: linear-gradient(135deg, #04382B 0%, #064E3B 100%); padding: 24px; color: #FFFFFF;">
            <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #F3D992; text-transform: uppercase;">
              Account Activated Successfully
            </div>
            <h1 style="margin: 6px 0 0; font-size: 22px; color: #FFFFFF;">Welcome to GETIT, ${escapeHtml(cleanName)}!</h1>
          </div>
          <div style="padding: 24px; color: #334155; font-size: 14px; line-height: 1.65;">
            <p style="margin: 0 0 14px;">Your GETIT account is now live and synced across the platform.</p>
            <div style="background: #ECF7F2; border: 1.5px solid #6EE7B7; border-radius: 14px; padding: 16px; margin-bottom: 18px; color: #064E3B;">
              <div><strong>Official Partner ID:</strong> <span style="font-size: 16px; font-weight: 900;">${escapeHtml(generatedStaffId)}</span></div>
              <div style="margin-top: 5px;"><strong>Role:</strong> ${escapeHtml(resolvedPosition)}</div>
              <div style="margin-top: 5px;"><strong>Territory:</strong> ${escapeHtml(cleanState)} ${cleanCity ? `(${escapeHtml(cleanCity)})` : ''}</div>
              <div style="margin-top: 5px;"><strong>Login Email:</strong> ${escapeHtml(cleanEmail)}</div>
            </div>
            <p style="margin: 0 0 18px;">Sign in anytime using your <strong>Email &amp; Password</strong> (or your Official ID) with Email OTP verification:</p>
            <div style="text-align: center;">
              <a href="${loginUrl}" style="display: inline-block; background: #064E3B; color: #FFFFFF; font-weight: 800; padding: 12px 24px; border-radius: 10px; text-decoration: none;">
                Sign In to GETIT Portal →
              </a>
            </div>
          </div>
        </div>
      </div>
    `,
  }).catch(() => {});

  return {
    staffId: generatedStaffId,
    staffAccount: staffPayload,
  };
}

// =========================================================================
// 3. UNIVERSAL 2FA EMAIL OTP ON LOGIN (ALL HQ, STAFF, MANAGERS & AGENTS)
// =========================================================================

export async function sendStaffLoginOtp(account) {
  const { to, displayEmail, isFallbackRouted } = resolveAccountOtpRecipients(account);
  const code = generateSixDigitOtp();
  const keyEmail = String(displayEmail).toLowerCase();

  await storeOtpChallenge({
    email: keyEmail,
    purpose: 'LOGIN',
    code,
    meta: {
      staffId: account?.staffId || account?.agentStaffId || '',
      roleTier: account?.roleTier || '',
    },
  });

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', -apple-system, sans-serif; background: #FBF8F3; padding: 28px;">
      <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 18px; border: 1px solid #E6E0D4; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #04382B 0%, #064E3B 100%); padding: 22px 24px; color: #FFFFFF;">
          <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #F3D992; text-transform: uppercase;">
            GETIT 2-Step Sign-In Security
          </div>
          <h2 style="margin: 6px 0 0; font-size: 20px; color: #FFFFFF;">Your Login Verification Code</h2>
        </div>
        <div style="padding: 24px; color: #334155; font-size: 14px; line-height: 1.6;">
          <p style="margin: 0 0 12px;">Hello <strong>${escapeHtml(account?.fullName || 'GETIT Team Member')}</strong> (${escapeHtml(account?.staffId || account?.agentStaffId || 'Staff')}),</p>
          <p style="margin: 0 0 14px;">Enter this 6-digit security code to complete your sign-in to the GETIT Portal:</p>
          <div style="text-align: center; background: #ECF7F2; border: 2px dashed #056B4B; border-radius: 14px; padding: 18px; margin: 18px 0;">
            <span style="font-family: 'Outfit', monospace; font-size: 34px; font-weight: 900; letter-spacing: 0.25em; color: #064E3B;">${code}</span>
          </div>
          <p style="font-size: 12.5px; color: #64748B; margin: 0;">
            This code expires in <strong>10 minutes</strong>. If you did not try to sign in, change your password immediately and alert GETIT HQ.
          </p>
        </div>
      </div>
    </div>
  `;

  await dispatchEmailViaRelay({
    to,
    subject: `${code} is your GETIT Portal Login Code`,
    html,
  });

  return {
    sent: true,
    verifyEmailKey: keyEmail,
    maskedEmail: maskEmailAddress(displayEmail),
    isFallbackRouted,
  };
}

export async function verifyStaffLoginOtp({ verifyEmailKey, otpCode }) {
  return verifyOtpChallenge({
    email: verifyEmailKey,
    purpose: 'LOGIN',
    code: otpCode,
  });
}

// =========================================================================
// 4. UNIVERSAL FORGOT PASSWORD WITH EMAIL OTP (UPDATES SUPABASE LIVE)
// =========================================================================

export async function findStaffAccountForReset(identifier, localStaffAccounts = []) {
  const clean = String(identifier || '').trim();
  const cleanUpper = clean.toUpperCase();
  const cleanLower = clean.toLowerCase();
  if (!clean) throw new Error('Please enter your registered Email Address or Staff / Partner ID.');

  // 1. Check live Supabase `staff_accounts` first
  const { data: rows } = await supabase
    .from('staff_accounts')
    .select('*')
    .or(`staff_id.ilike.${cleanUpper},email.ilike.${cleanLower}`)
    .limit(5);

  const activeDb = (rows || []).find(
    (r) => String(r.status || 'active').toLowerCase() !== 'deleted'
  );

  if (activeDb) {
    const p = parseJsonSafe(activeDb.payload) || {};
    return {
      source: 'supabase',
      staffId: activeDb.staff_id,
      fullName: activeDb.full_name || p.fullName || 'GETIT Member',
      email: activeDb.email || p.email || '',
      roleTier: activeDb.role_tier || p.roleTier || '',
      status: activeDb.status || 'active',
      rawRow: activeDb,
      payload: p,
    };
  }

  // 2. Fallback to local staff accounts (e.g. GET-001 if not synced yet)
  const localMatch = (localStaffAccounts || []).find(
    (s) =>
      String(s.status || 'active').toLowerCase() !== 'deleted' &&
      (String(s.staffId || '').toUpperCase() === cleanUpper ||
        String(s.email || '').toLowerCase() === cleanLower)
  );
  if (localMatch) {
    return {
      source: 'local',
      staffId: localMatch.staffId,
      fullName: localMatch.fullName || 'GETIT Member',
      email: localMatch.email || '',
      roleTier: localMatch.roleTier || '',
      status: localMatch.status || 'active',
      rawRow: null,
      payload: localMatch,
    };
  }

  throw new Error('No active GETIT account found for that email or Staff ID.');
}

export async function requestPasswordResetOtp(identifier, localStaffAccounts = []) {
  const account = await findStaffAccountForReset(identifier, localStaffAccounts);
  const statusLower = String(account.status || 'active').toLowerCase();
  if (['restricted', 'suspended', 'inactive', 'deactivated'].includes(statusLower)) {
    throw new Error(`Account ${account.staffId} is currently restricted. Contact GETIT HQ.`);
  }

  const { to, displayEmail, isFallbackRouted } = resolveAccountOtpRecipients(account);
  const keyEmail = String(displayEmail).toLowerCase();
  const code = generateSixDigitOtp();

  await storeOtpChallenge({
    email: keyEmail,
    purpose: 'RESET_PASSWORD',
    code,
    meta: { staffId: account.staffId },
  });

  const html = `
    <div style="font-family: 'Plus Jakarta Sans', -apple-system, sans-serif; background: #FBF8F3; padding: 28px;">
      <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 18px; border: 1px solid #E6E0D4; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #78350F 0%, #B45309 100%); padding: 22px 24px; color: #FFFFFF;">
          <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #FEF3C7; text-transform: uppercase;">
            GETIT Password Reset
          </div>
          <h2 style="margin: 6px 0 0; font-size: 20px; color: #FFFFFF;">Password Reset Verification Code</h2>
        </div>
        <div style="padding: 24px; color: #334155; font-size: 14px; line-height: 1.6;">
          <p style="margin: 0 0 12px;">Hello <strong>${escapeHtml(account.fullName)}</strong> (${escapeHtml(account.staffId)}),</p>
          <p style="margin: 0 0 14px;">Enter this 6-digit code to reset your GETIT Portal password:</p>
          <div style="text-align: center; background: #FFFBEB; border: 2px dashed #D97706; border-radius: 14px; padding: 18px; margin: 18px 0;">
            <span style="font-family: 'Outfit', monospace; font-size: 34px; font-weight: 900; letter-spacing: 0.25em; color: #92400E;">${code}</span>
          </div>
          <p style="font-size: 12.5px; color: #64748B; margin: 0;">This code expires in <strong>10 minutes</strong>. If you did not request a password reset, you can safely ignore this email.</p>
        </div>
      </div>
    </div>
  `;

  await dispatchEmailViaRelay({
    to,
    subject: `${code} is your GETIT Password Reset Code`,
    html,
  });

  return {
    staffId: account.staffId,
    fullName: account.fullName,
    verifyEmailKey: keyEmail,
    maskedEmail: maskEmailAddress(displayEmail),
    isFallbackRouted,
  };
}

export async function confirmPasswordResetWithOtp({
  identifier,
  verifyEmailKey,
  otpCode,
  newPassword,
  localStaffAccounts = [],
}) {
  const cleanPwd = String(newPassword || '');
  if (cleanPwd.length < 8) {
    throw new Error('New password must be at least 8 characters long.');
  }

  await verifyOtpChallenge({
    email: verifyEmailKey,
    purpose: 'RESET_PASSWORD',
    code: otpCode,
  });

  const account = await findStaffAccountForReset(identifier, localStaffAccounts);
  const nowIso = new Date().toISOString();
  const updatedPayload = {
    ...(account.payload || {}),
    staffId: account.staffId,
    fullName: account.fullName,
    email: account.email,
    roleTier: account.roleTier,
    password: cleanPwd,
    passwordResetAt: nowIso,
  };

  if (account.rawRow) {
    const { error } = await supabase
      .from('staff_accounts')
      .update({
        password: cleanPwd,
        payload: updatedPayload,
      })
      .eq('staff_id', account.staffId);
    if (error) {
      throw new Error(`Could not update password in Supabase: ${error.message}`);
    }
  } else {
    const { error } = await supabase.from('staff_accounts').upsert(
      {
        staff_id: account.staffId,
        full_name: account.fullName,
        email: account.email,
        phone: account.payload?.phone || '',
        position: account.payload?.position || 'Staff',
        department: account.payload?.department || 'Operations',
        role_tier: account.roleTier || 'OPERATIONS',
        password: cleanPwd,
        status: 'active',
        permissions: account.payload?.permissions || {},
        territory_scope: account.payload?.territoryScope || {},
        payload: updatedPayload,
      },
      { onConflict: 'staff_id' }
    );
    if (error) {
      throw new Error(`Could not sync new password to Supabase: ${error.message}`);
    }
  }

  await supabase.from('audit_logs').insert({
    id: `pwd-reset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: 'PASSWORD_RESET_COMPLETED',
    user_identifier: account.staffId,
    payload: JSON.stringify({ staffId: account.staffId, email: account.email, resetAt: nowIso }),
    created_at: nowIso,
  });

  return {
    success: true,
    staffId: account.staffId,
    email: account.email,
    newPassword: cleanPwd,
  };
}
