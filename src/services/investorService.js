import { supabase } from '../lib/supabase.js';

/**
 * =========================================================================
 * GETIT INVESTOR PORTAL — FINANCIAL CONSTANTS, CALCULATOR & SUPABASE SERVICE
 * =========================================================================
 * All figures represent proposed / indicative parameters for the founder's
 * secondary share-sale opportunity (not a public offer of securities).
 */

export const INVESTOR_CONSTANTS = {
  PROPOSED_VALUATION_NGN: 3_000_000_000, // ₦3,000,000,000
  AVAILABLE_EQUITY_PCT: 10, // 10%
  AVAILABLE_OPPORTUNITY_NGN: 300_000_000, // ₦300,000,000
  VALUE_PER_ONE_PCT_NGN: 30_000_000, // ₦30,000,000
  PRICE_PER_SHARE_NGN: 300, // ₦300
  ILLUSTRATIVE_TOTAL_SHARES: 10_000_000, // 10,000,000
  ILLUSTRATIVE_AVAILABLE_SHARES: 1_000_000, // 1,000,000
  COMPANY_EMAIL: 'admin@getitng.com',
  COMPANY_WEBSITE: 'https://getitng.com',
};

export const SUGGESTED_INVESTMENT_AMOUNTS = [
  10_000,
  30_000,
  50_000,
  100_000,
  500_000,
  1_000_000,
  2_000_000,
  3_000_000,
  5_000_000,
  10_000_000,
  15_000_000,
  30_000_000,
  150_000_000,
  300_000_000,
];

export const EXISTING_SHAREHOLDERS = [
  {
    id: 'founder',
    name: 'Founder',
    ownershipPct: 75,
    shares: 7_500_000,
    color: '#064E3B',
    roleNote: 'Controlling Founder Equity',
  },
  {
    id: 'investor_1',
    name: 'Dr. Joeseph Asamoah',
    ownershipPct: 15,
    shares: 1_500_000,
    color: '#C8A24A',
    roleNote: 'First Early-Stage Investor',
  },
  {
    id: 'investor_2',
    name: 'Mr Jeremiah Dogbe',
    ownershipPct: 10,
    shares: 1_000_000,
    color: '#056B4B',
    roleNote: 'Second Early-Stage Investor',
  },
];

export const POST_SALE_SHAREHOLDERS = [
  {
    id: 'founder',
    name: 'Founder',
    ownershipPct: 65,
    shares: 6_500_000,
    color: '#064E3B',
    roleNote: 'Retained Founder Equity (down from 75%)',
  },
  {
    id: 'investor_1',
    name: 'Dr. Joeseph Asamoah',
    ownershipPct: 15,
    shares: 1_500_000,
    color: '#C8A24A',
    roleNote: 'Unchanged (No Dilution)',
  },
  {
    id: 'investor_2',
    name: 'Mr Jeremiah Dogbe',
    ownershipPct: 10,
    shares: 1_000_000,
    color: '#056B4B',
    roleNote: 'Unchanged (No Dilution)',
  },
  {
    id: 'new_investors',
    name: 'New Investors',
    ownershipPct: 10,
    shares: 1_000_000,
    color: '#10B981',
    roleNote: 'Acquired via Founder Secondary Sale',
  },
];

/**
 * Computes exact indicative ratios AND whole-share rounded-down estimates.
 * Actual shares must be whole shares (fractional shares are NEVER allocated).
 */
export function calculateInvestmentAllocation(rawAmountNaira) {
  const parsed = Number(rawAmountNaira);
  const amount = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed * 100) / 100 : 0;

  const {
    PROPOSED_VALUATION_NGN,
    AVAILABLE_OPPORTUNITY_NGN,
    PRICE_PER_SHARE_NGN,
    ILLUSTRATIVE_TOTAL_SHARES,
    ILLUSTRATIVE_AVAILABLE_SHARES,
  } = INVESTOR_CONSTANTS;

  const exactIndicativeShares = amount / PRICE_PER_SHARE_NGN;
  const wholeShares = Math.floor(amount / PRICE_PER_SHARE_NGN);
  const allocatedShareValueNaira = wholeShares * PRICE_PER_SHARE_NGN;
  const unallocatedCashBalanceNaira = Math.round((amount - allocatedShareValueNaira) * 100) / 100;

  const exactOwnershipPct = (amount / PROPOSED_VALUATION_NGN) * 100;
  const wholeShareOwnershipPct = (wholeShares / ILLUSTRATIVE_TOTAL_SHARES) * 100;

  const allocationConsumedPct = (amount / AVAILABLE_OPPORTUNITY_NGN) * 100;
  const wholeShareAllocationConsumedPct = (wholeShares / ILLUSTRATIVE_AVAILABLE_SHARES) * 100;

  const hasFractionalRemainder = unallocatedCashBalanceNaira > 0;
  const exceedsAvailableAllocation = amount > AVAILABLE_OPPORTUNITY_NGN;
  const belowMinimumOneShare = amount > 0 && amount < PRICE_PER_SHARE_NGN;

  return {
    amount,
    exactIndicativeShares,
    wholeShares,
    allocatedShareValueNaira,
    unallocatedCashBalanceNaira,
    exactOwnershipPct,
    wholeShareOwnershipPct,
    allocationConsumedPct,
    wholeShareAllocationConsumedPct,
    hasFractionalRemainder,
    exceedsAvailableAllocation,
    belowMinimumOneShare,
  };
}

export function formatNairaExact(amount, decimals = 0) {
  const num = Number(amount) || 0;
  return `₦${num.toLocaleString('en-NG', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatOwnershipPct(pct) {
  const num = Number(pct) || 0;
  if (num === 0) return '0%';
  if (num >= 1) return `${Number(num.toFixed(2))}%`;
  if (num >= 0.1) return `${Number(num.toFixed(4))}%`;
  return `${Number(num.toFixed(6))}%`;
}

export function formatExactSharesRatio(shares) {
  const num = Number(shares) || 0;
  if (Number.isInteger(num)) return num.toLocaleString('en-NG');
  return num.toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const LOCAL_ENQUIRIES_CACHE_KEY = 'getit_investor_enquiries_cache_v1';

function readLocalCache() {
  try {
    const raw = localStorage.getItem(LOCAL_ENQUIRIES_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalCache(items) {
  try {
    localStorage.setItem(LOCAL_ENQUIRIES_CACHE_KEY, JSON.stringify(items.slice(0, 200)));
  } catch {}
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Notifies GETIT Investor Relations via existing Vercel /api/send-email endpoint.
 * Never embeds or transmits secret API keys from the frontend.
 */
async function sendInvestorEnquiryAlertEmail(enquiry) {
  try {
    const html = `
      <div style="font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif; background: #FBF8F3; padding: 28px; color: #0F172A;">
        <div style="max-width: 620px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #E5DFD3; overflow: hidden;">
          <div style="background: linear-gradient(135deg, #064E3B 0%, #056B4B 100%); padding: 24px 28px; color: #FFFFFF;">
            <div style="font-size: 11px; font-weight: 800; letter-spacing: 0.14em; color: #E7C97B; text-transform: uppercase;">
              GETIT Investor Relations • New Enquiry
            </div>
            <h1 style="margin: 8px 0 0; font-size: 22px; font-weight: 800; color: #FFFFFF;">
              Prospective Investor Enquiry (${escapeHtml(enquiry.enquiryRef)})
            </h1>
          </div>
          <div style="padding: 26px 28px; font-size: 14px; line-height: 1.65;">
            <p style="margin: 0 0 18px; color: #334155;">
              A new proposed investment enquiry has been submitted through the GETIT Investor Portal.
            </p>
            <div style="background: #FBF8F3; border: 1px solid #E8DFC8; border-radius: 12px; padding: 18px; margin-bottom: 18px;">
              <div><strong>Reference:</strong> ${escapeHtml(enquiry.enquiryRef)}</div>
              <div style="margin-top: 6px;"><strong>Full Name:</strong> ${escapeHtml(enquiry.fullName)}</div>
              <div style="margin-top: 6px;"><strong>Email:</strong> ${escapeHtml(enquiry.email)}</div>
              <div style="margin-top: 6px;"><strong>Phone:</strong> ${escapeHtml(enquiry.phone)}</div>
              <div style="margin-top: 6px;"><strong>Country:</strong> ${escapeHtml(enquiry.country)}</div>
              <div style="margin-top: 10px; padding-top: 10px; border-top: 1px dashed #D6C79C;">
                <strong>Proposed Investment Amount:</strong> ${escapeHtml(formatNairaExact(enquiry.proposedAmountNgn))}
              </div>
              <div style="margin-top: 4px;">
                <strong>Indicative Whole-Share Estimate:</strong> ${enquiry.indicativeWholeShares.toLocaleString('en-NG')} shares (${escapeHtml(formatOwnershipPct(enquiry.indicativeOwnershipPct))} indicative ownership)
              </div>
              ${enquiry.indicativeCashBalanceNgn > 0 ? `<div style="margin-top: 4px;"><strong>Corresponding Cash Balance:</strong> ${escapeHtml(formatNairaExact(enquiry.indicativeCashBalanceNgn))}</div>` : ''}
            </div>
            <div style="margin-bottom: 18px;">
              <div style="font-size: 12px; font-weight: 800; color: #064E3B; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 6px;">
                Investor Message
              </div>
              <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 14px; color: #1E293B; white-space: pre-wrap;">${escapeHtml(enquiry.message || 'No additional message provided.')}</div>
            </div>
            <p style="font-size: 12px; color: #64748B; margin: 0;">
              Review and manage this enquiry securely in the GETIT Executive Admin Dashboard under Investor Relations. No share transfer or payment has been processed.
            </p>
          </div>
        </div>
      </div>
    `;

    const res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'GETIT Investor Relations <careers@getitng.com>',
        to: [INVESTOR_CONSTANTS.COMPANY_EMAIL],
        subject: `New GETIT Investor Enquiry: ${enquiry.fullName} (${formatNairaExact(enquiry.proposedAmountNgn)}) — ${enquiry.enquiryRef}`,
        html,
      }),
    });

    const data = await res.json().catch(() => ({}));
    return {
      sent: Boolean(res.ok && (data.id || data.routedToSandboxOwner)),
      id: data.id || null,
      routedToSandboxOwner: data.routedToSandboxOwner || null,
    };
  } catch (err) {
    console.warn('[Investor Portal] Email notification notice:', err?.message);
    return { sent: false, error: err?.message || 'Email relay unavailable' };
  }
}

/**
 * Validates and securely stores a prospective investor enquiry in Supabase.
 * Primary table: public.investor_enquiries.
 * Automatic resilience fallback: public.audit_logs (action = 'INVESTOR_ENQUIRY')
 * if the investor_enquiries SQL migration has not yet been executed on Supabase.
 */
export async function submitInvestorEnquiry(formData) {
  const fullName = String(formData.fullName || '').trim();
  const email = String(formData.email || '').trim().toLowerCase();
  const phone = String(formData.phone || '').trim();
  const country = String(formData.country || 'Nigeria').trim();
  const proposedAmountNgn = Number(String(formData.proposedAmount || '').replace(/[^\d.]/g, ''));
  const message = String(formData.message || '').trim();

  // Strict client-side validation
  if (fullName.length < 2) {
    throw new Error('Please enter your full name.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (phone.replace(/\D/g, '').length < 7) {
    throw new Error('Please enter a valid phone number including country/area digits.');
  }
  if (!country) {
    throw new Error('Please select or enter your country.');
  }
  if (!Number.isFinite(proposedAmountNgn) || proposedAmountNgn < INVESTOR_CONSTANTS.PRICE_PER_SHARE_NGN) {
    throw new Error(`Please enter a proposed investment amount of at least ${formatNairaExact(INVESTOR_CONSTANTS.PRICE_PER_SHARE_NGN)}.`);
  }

  // Guard against accidental sensitive credential submission
  const sensitivePattern = /\b(cvv|cvc|pin code|bank password|card number|bvn)\b/i;
  if (sensitivePattern.test(message)) {
    throw new Error('Please do not include bank passwords, card details, PINs, or sensitive financial credentials in your message.');
  }

  const calc = calculateInvestmentAllocation(proposedAmountNgn);
  const nowIso = new Date().toISOString();
  const randomSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const enquiryId = `inv-${Date.now()}-${randomSuffix.toLowerCase()}`;
  const enquiryRef = `GETIT-INV-${new Date().getFullYear()}-${randomSuffix}`;
  const sourceUrl = typeof window !== 'undefined' ? window.location.href : '/investors';

  const normalizedRecord = {
    id: enquiryId,
    enquiryRef,
    fullName,
    email,
    phone,
    country,
    proposedAmountNgn: calc.amount,
    indicativeWholeShares: calc.wholeShares,
    indicativeCashBalanceNgn: calc.unallocatedCashBalanceNaira,
    indicativeOwnershipPct: Number(calc.wholeShareOwnershipPct.toFixed(6)),
    allocationConsumedPct: Number(calc.wholeShareAllocationConsumedPct.toFixed(4)),
    message,
    status: 'NEW',
    adminNotes: null,
    reviewedBy: null,
    reviewedAt: null,
    sourceUrl,
    createdAt: nowIso,
  };

  let persistedStorage = null;

  // 1. Attempt primary dedicated table: public.investor_enquiries
  const primaryRow = {
    id: normalizedRecord.id,
    enquiry_ref: normalizedRecord.enquiryRef,
    full_name: normalizedRecord.fullName,
    email: normalizedRecord.email,
    phone: normalizedRecord.phone,
    country: normalizedRecord.country,
    proposed_amount_ngn: normalizedRecord.proposedAmountNgn,
    indicative_whole_shares: normalizedRecord.indicativeWholeShares,
    indicative_cash_balance_ngn: normalizedRecord.indicativeCashBalanceNgn,
    indicative_ownership_pct: normalizedRecord.indicativeOwnershipPct,
    allocation_consumed_pct: normalizedRecord.allocationConsumedPct,
    message: normalizedRecord.message || null,
    status: 'NEW',
    source_url: normalizedRecord.sourceUrl,
    created_at: nowIso,
  };

  const { error: primaryErr } = await supabase.from('investor_enquiries').insert(primaryRow);

  if (!primaryErr) {
    persistedStorage = 'investor_enquiries';
  } else {
    const errMsg = String(primaryErr.message || '');
    const isMissingTable =
      primaryErr.code === '42P01' ||
      primaryErr.code === 'PGRST205' ||
      errMsg.toLowerCase().includes('could not find the table') ||
      errMsg.toLowerCase().includes('does not exist');

    if (!isMissingTable) {
      throw new Error(`Unable to save enquiry securely: ${errMsg || 'Database error'}`);
    }

    // 2. Fallback to existing Supabase public.audit_logs so enquiries are still 100% live in Supabase
    const { error: fallbackErr } = await supabase.from('audit_logs').insert({
      id: normalizedRecord.id,
      action: 'INVESTOR_ENQUIRY',
      user_identifier: normalizedRecord.email,
      payload: JSON.stringify(normalizedRecord),
      created_at: nowIso,
    });

    if (fallbackErr) {
      throw new Error(`Unable to save your enquiry to Supabase right now (${fallbackErr.message}). Please try again or email ${INVESTOR_CONSTANTS.COMPANY_EMAIL}.`);
    }
    persistedStorage = 'audit_logs';
  }

  // Keep local mirror updated for immediate admin review in same browser
  const cached = readLocalCache();
  writeLocalCache([normalizedRecord, ...cached.filter((c) => c.id !== normalizedRecord.id)]);

  // Trigger email notification to GETIT company contact (non-blocking if email relay is offline)
  const emailAlert = await sendInvestorEnquiryAlertEmail(normalizedRecord);

  return {
    success: true,
    enquiry: normalizedRecord,
    storage: persistedStorage,
    emailAlert,
  };
}

function mapPrimaryRow(row) {
  return {
    id: row.id,
    enquiryRef: row.enquiry_ref || row.id,
    fullName: row.full_name || 'Prospective Investor',
    email: row.email || '',
    phone: row.phone || '',
    country: row.country || 'Nigeria',
    proposedAmountNgn: Number(row.proposed_amount_ngn) || 0,
    indicativeWholeShares: Number(row.indicative_whole_shares) || 0,
    indicativeCashBalanceNgn: Number(row.indicative_cash_balance_ngn) || 0,
    indicativeOwnershipPct: Number(row.indicative_ownership_pct) || 0,
    allocationConsumedPct: Number(row.allocation_consumed_pct) || 0,
    message: row.message || '',
    status: row.status || 'NEW',
    adminNotes: row.admin_notes || '',
    reviewedBy: row.reviewed_by || null,
    reviewedAt: row.reviewed_at || null,
    sourceUrl: row.source_url || '/investors',
    createdAt: row.created_at || new Date().toISOString(),
    _sourceTable: 'investor_enquiries',
  };
}

/**
 * Fetches all submitted investor enquiries for authorised GETIT Administrators.
 * Merges dedicated investor_enquiries rows and any audit_logs fallback entries.
 */
export async function fetchInvestorEnquiries() {
  let primaryTableAvailable = false;
  const byId = new Map();

  // 1. Fetch from primary investor_enquiries table
  try {
    const { data, error } = await supabase
      .from('investor_enquiries')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);

    if (!error && Array.isArray(data)) {
      primaryTableAvailable = true;
      data.forEach((row) => {
        const mapped = mapPrimaryRow(row);
        byId.set(mapped.id, mapped);
      });
    }
  } catch (err) {
    console.warn('[Investor Admin] Primary table lookup notice:', err?.message);
  }

  // 2. Also fetch fallback enquiries & status updates from audit_logs
  try {
    const { data: logs, error: logErr } = await supabase
      .from('audit_logs')
      .select('*')
      .in('action', ['INVESTOR_ENQUIRY', 'INVESTOR_ENQUIRY_STATUS'])
      .order('created_at', { ascending: true })
      .limit(500);

    if (!logErr && Array.isArray(logs)) {
      logs.forEach((row) => {
        let parsed = null;
        try {
          parsed = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
        } catch {
          parsed = null;
        }
        if (!parsed) return;

        if (row.action === 'INVESTOR_ENQUIRY') {
          const id = parsed.id || row.id;
          if (!byId.has(id)) {
            byId.set(id, {
              ...parsed,
              id,
              createdAt: parsed.createdAt || row.created_at,
              _sourceTable: 'audit_logs',
            });
          }
        } else if (row.action === 'INVESTOR_ENQUIRY_STATUS' && parsed.enquiryId) {
          const existing = byId.get(parsed.enquiryId);
          if (existing && existing._sourceTable === 'audit_logs') {
            byId.set(parsed.enquiryId, {
              ...existing,
              status: parsed.status || existing.status,
              adminNotes: parsed.adminNotes !== undefined ? parsed.adminNotes : existing.adminNotes,
              reviewedBy: parsed.reviewedBy || existing.reviewedBy,
              reviewedAt: parsed.reviewedAt || row.created_at,
            });
          }
        }
      });
    }
  } catch (err) {
    console.warn('[Investor Admin] Fallback audit_logs lookup notice:', err?.message);
  }

  const list = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  if (list.length > 0) {
    writeLocalCache(list);
  }

  return {
    enquiries: list,
    primaryTableAvailable,
  };
}

/**
 * Updates review status & internal admin notes on an investor enquiry.
 */
export async function updateInvestorEnquiryStatus(enquiry, { status, adminNotes, reviewedBy }) {
  const nowIso = new Date().toISOString();
  const nextStatus = status || enquiry.status || 'REVIEWING';
  const nextNotes = adminNotes !== undefined ? String(adminNotes).trim() : enquiry.adminNotes || '';

  if (enquiry._sourceTable === 'investor_enquiries') {
    const { error } = await supabase
      .from('investor_enquiries')
      .update({
        status: nextStatus,
        admin_notes: nextNotes || null,
        reviewed_by: reviewedBy || 'HQ Admin',
        reviewed_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', enquiry.id);

    if (error) {
      throw new Error(error.message || 'Could not update enquiry status');
    }
  } else {
    const { error } = await supabase.from('audit_logs').insert({
      id: `inv-upd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      action: 'INVESTOR_ENQUIRY_STATUS',
      user_identifier: reviewedBy || 'HQ Admin',
      payload: JSON.stringify({
        enquiryId: enquiry.id,
        status: nextStatus,
        adminNotes: nextNotes,
        reviewedBy: reviewedBy || 'HQ Admin',
        reviewedAt: nowIso,
      }),
      created_at: nowIso,
    });
    if (error) {
      throw new Error(error.message || 'Could not record enquiry review update');
    }
  }

  return {
    ...enquiry,
    status: nextStatus,
    adminNotes: nextNotes,
    reviewedBy: reviewedBy || 'HQ Admin',
    reviewedAt: nowIso,
  };
}
