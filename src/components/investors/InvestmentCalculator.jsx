import React, { useState, useMemo } from 'react';
import { Calculator, AlertCircle, ArrowDownRight, CheckCircle2, Info, ChevronDown, ChevronUp } from 'lucide-react';
import {
  INVESTOR_CONSTANTS,
  SUGGESTED_INVESTMENT_AMOUNTS,
  calculateInvestmentAllocation,
  formatNairaExact,
  formatOwnershipPct,
  formatExactSharesRatio,
} from '../../services/investorService';

/**
 * Interactive GETIT Investment Calculator
 * - Instant recalculation on manual Naira entry or preset pill click
 * - Strictly enforces WHOLE SHARES ONLY (rounded down + corresponding cash balance shown)
 * - Displays all 14 indicative guide tiers clickable into the calculator
 */
export default function InvestmentCalculator({ onSelectForEnquiry }) {
  const [rawInput, setRawInput] = useState('3000000');
  const [showFullGuide, setShowFullGuide] = useState(true);

  const numericAmount = useMemo(() => {
    const cleaned = String(rawInput || '').replace(/[^\d]/g, '');
    return cleaned ? Number(cleaned) : 0;
  }, [rawInput]);

  const calc = useMemo(() => calculateInvestmentAllocation(numericAmount), [numericAmount]);

  const handleInputChange = (e) => {
    const digitsOnly = e.target.value.replace(/[^\d]/g, '');
    // Cap input length to prevent overflow while allowing beyond ₦300M to trigger allocation cap notice
    setRawInput(digitsOnly.slice(0, 12));
  };

  const formattedDisplayInput = rawInput
    ? Number(rawInput).toLocaleString('en-NG')
    : '';

  const cappedProgressPct = Math.min(100, Math.max(0, calc.allocationConsumedPct));

  return (
    <div className="inv-calc-shell">
      <div className="inv-calc-top">
        {/* Left: Input & Suggested Tiers */}
        <div className="inv-calc-input-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calculator size={18} color="#064E3B" />
              <span style={{ fontSize: '12px', fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: '#064E3B' }}>
                Enter Proposed Investment (NGN)
              </span>
            </div>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                padding: '3px 9px',
                borderRadius: '999px',
                background: '#FAF4E4',
                color: '#8F6D22',
                border: '1px solid #E8D5A3',
              }}
            >
              ₦300 / Share (Indicative)
            </span>
          </div>

          <label htmlFor="inv-amount-input" className="inv-money-input-wrap">
            <span className="inv-money-prefix">₦</span>
            <input
              id="inv-amount-input"
              type="text"
              inputMode="numeric"
              value={formattedDisplayInput}
              onChange={handleInputChange}
              placeholder="3,000,000"
              aria-label="Proposed investment amount in Nigerian Naira"
              className="inv-money-input inv-tabular"
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', fontSize: '12px', color: '#5F736B' }}>
            <span>Formula: Shares = Amount ÷ ₦300 (rounded down to whole shares)</span>
            {rawInput && (
              <button
                type="button"
                onClick={() => setRawInput('')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#064E3B',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Suggested Investment Presets */}
          <div style={{ marginTop: '22px' }}>
            <div style={{ fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#5F736B' }}>
              Suggested Investment Amounts
            </div>
            <div className="inv-presets-grid">
              {SUGGESTED_INVESTMENT_AMOUNTS.map((amt) => {
                const isSelected = numericAmount === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setRawInput(String(amt))}
                    className={`inv-preset-btn inv-tabular ${isSelected ? 'active' : ''}`}
                  >
                    {formatNairaExact(amt)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Whole-Share Policy Explanation Box */}
          <div
            style={{
              marginTop: '22px',
              padding: '14px 16px',
              borderRadius: '12px',
              background: '#FFFFFF',
              border: '1px solid #E6E0D4',
              display: 'flex',
              gap: '10px',
              alignItems: 'flex-start',
            }}
          >
            <Info size={17} color="#064E3B" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '12.5px', color: '#334840', lineHeight: 1.55 }}>
              <strong style={{ color: '#064E3B' }}>Whole-Share Allocation Policy:</strong> Actual shares must be issued and transferred as <strong>whole shares only</strong> — no fractional shares are allocated. Where an entered amount is not an exact multiple of ₦300, the estimated final allocation is <strong>rounded down</strong> and the corresponding cash balance is shown. Final allocation is confirmed exclusively through executed legal share-transfer documentation.
            </div>
          </div>
        </div>

        {/* Right: Instant Institutional Output Readout */}
        <div className="inv-calc-output-panel">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '16px' }}>
              <span style={{ fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#F3D992' }}>
                Proposed / Indicative Allocation Estimate
              </span>
              <span style={{ fontSize: '11px', fontWeight: 700, color: 'rgba(255,255,255,0.75)' }}>
                Updates Instantly
              </span>
            </div>

            <div className="inv-calc-results-grid">
              {/* 1. Investment Amount */}
              <div className="inv-calc-metric">
                <div className="inv-calc-metric-label">Investment Amount</div>
                <div className="inv-calc-metric-val inv-tabular">
                  {formatNairaExact(calc.amount)}
                </div>
                <div className="inv-calc-metric-sub">
                  {calc.hasFractionalRemainder
                    ? `${formatNairaExact(calc.allocatedShareValueNaira)} allocated to shares`
                    : 'Exact multiple of ₦300'}
                </div>
              </div>

              {/* 2. Whole Shares Allocated (Rounded Down) */}
              <div className="inv-calc-metric inv-calc-metric-gold">
                <div className="inv-calc-metric-label">Whole Shares (Final Est.)</div>
                <div className="inv-calc-metric-val inv-tabular">
                  {calc.wholeShares.toLocaleString('en-NG')}
                </div>
                <div className="inv-calc-metric-sub">
                  {calc.hasFractionalRemainder
                    ? `Ratio: ${formatExactSharesRatio(calc.exactIndicativeShares)} • Rounded down`
                    : 'Whole shares (no fractions)'}
                </div>
              </div>

              {/* 3. Ownership Percentage */}
              <div className="inv-calc-metric">
                <div className="inv-calc-metric-label">Indicative Ownership</div>
                <div className="inv-calc-metric-val inv-tabular">
                  {formatOwnershipPct(calc.wholeShareOwnershipPct)}
                </div>
                <div className="inv-calc-metric-sub">
                  {calc.hasFractionalRemainder
                    ? `Unrounded ratio: ${formatOwnershipPct(calc.exactOwnershipPct)}`
                    : `Of ₦3,000,000,000 valuation`}
                </div>
              </div>

              {/* 4. % of Available 10% Allocation Consumed */}
              <div className="inv-calc-metric">
                <div className="inv-calc-metric-label">% of 10% Pool Consumed</div>
                <div className="inv-calc-metric-val inv-tabular">
                  {formatOwnershipPct(calc.wholeShareAllocationConsumedPct)}
                </div>
                <div className="inv-calc-metric-sub">
                  Of ₦300,000,000 (1,000,000 shares)
                </div>
              </div>
            </div>

            {/* Corresponding Cash Balance Callout when Fractional Remainder Exists */}
            {calc.hasFractionalRemainder && (
              <div
                style={{
                  marginTop: '14px',
                  padding: '12px 14px',
                  borderRadius: '12px',
                  background: 'rgba(200, 162, 74, 0.18)',
                  border: '1px solid rgba(243, 217, 146, 0.45)',
                  fontSize: '12.5px',
                  color: '#FFFBEB',
                  lineHeight: 1.5,
                }}
              >
                <strong>Corresponding Unallocated Cash Balance: {formatNairaExact(calc.unallocatedCashBalanceNaira)}</strong>
                <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.85)', marginTop: '2px' }}>
                  {calc.wholeShares.toLocaleString('en-NG')} whole shares × ₦300 = {formatNairaExact(calc.allocatedShareValueNaira)}. Because fractional shares are not allocated, {formatNairaExact(calc.unallocatedCashBalanceNaira)} remains as cash balance (or top up by {formatNairaExact(INVESTOR_CONSTANTS.PRICE_PER_SHARE_NGN - calc.unallocatedCashBalanceNaira)} for {(calc.wholeShares + 1).toLocaleString('en-NG')} whole shares).
                </div>
              </div>
            )}

            {/* Warnings: Below 1 share or Exceeds ₦300M pool */}
            {calc.belowMinimumOneShare && (
              <div
                style={{
                  marginTop: '14px',
                  padding: '11px 14px',
                  borderRadius: '11px',
                  background: 'rgba(239, 68, 68, 0.18)',
                  border: '1px solid rgba(252, 165, 165, 0.45)',
                  display: 'flex',
                  gap: '8px',
                  alignItems: 'center',
                  fontSize: '12.5px',
                  color: '#FEE2E2',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>Minimum illustrative single whole share is ₦300. Enter ₦300 or more to estimate whole-share allocation.</span>
              </div>
            )}

            {calc.exceedsAvailableAllocation && (
              <div
                style={{
                  marginTop: '14px',
                  padding: '11px 14px',
                  borderRadius: '11px',
                  background: 'rgba(245, 158, 11, 0.2)',
                  border: '1px solid rgba(253, 224, 71, 0.5)',
                  display: 'flex',
                  gap: '8px',
                  alignItems: 'flex-start',
                  fontSize: '12.5px',
                  color: '#FEF3C7',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Amount exceeds the proposed 10% secondary allocation cap of <strong>₦300,000,000</strong> (1,000,000 shares). Submit an enquiry for bespoke discussion subject to founder approval.
                </span>
              </div>
            )}

            {/* Pool Allocation Progress Bar */}
            <div style={{ marginTop: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'rgba(255,255,255,0.8)', fontWeight: 600 }}>
                <span>Proposed 10% Allocation Progress</span>
                <span className="inv-tabular">{cappedProgressPct.toFixed(2)}% of available pool</span>
              </div>
              <div className="inv-progress-track">
                <div
                  className="inv-progress-fill"
                  style={{ width: `${Math.max(calc.amount > 0 ? 1.5 : 0, cappedProgressPct)}%` }}
                />
              </div>
            </div>
          </div>

          {/* CTA to Pre-fill Enquiry Form */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.14)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12px', color: 'rgba(255,255,255,0.82)' }}>
              <CheckCircle2 size={15} color="#34D399" />
              <span>Indicative estimate — subject to legal documentation</span>
            </div>
            {onSelectForEnquiry && (
              <button
                type="button"
                className="inv-btn-gold"
                onClick={() => onSelectForEnquiry(calc.amount || 3_000_000)}
                style={{ padding: '10px 18px', fontSize: '13px' }}
              >
                <span>Enquire With This Amount</span>
                <ArrowDownRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom: Interactive Indicative Investment & Equity Guide Table (All 14 Reference Tiers) */}
      <div style={{ borderTop: '1px solid #E6E0D4', background: '#FFFFFF' }}>
        <button
          type="button"
          onClick={() => setShowFullGuide((v) => !v)}
          style={{
            width: '100%',
            padding: '18px 28px',
            background: '#FBF8F3',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            color: '#064E3B',
            fontFamily: "'Outfit', sans-serif",
            fontSize: '15px',
            fontWeight: 800,
          }}
        >
          <span>Indicative Investment &amp; Equity Guide (Click any row to load into calculator)</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 700, color: '#5F736B' }}>
            {showFullGuide ? 'Hide Table' : 'Show All 14 Tiers'}
            {showFullGuide ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </button>

        {showFullGuide && (
          <div className="inv-table-wrap" style={{ padding: '0 0 8px' }}>
            <table className="inv-table">
              <thead>
                <tr>
                  <th>Investment Amount</th>
                  <th style={{ textAlign: 'right' }}>Illustrative Ratio (÷ ₦300)</th>
                  <th style={{ textAlign: 'right' }}>Whole-Share Estimate</th>
                  <th style={{ textAlign: 'right' }}>Cash Balance</th>
                  <th style={{ textAlign: 'right' }}>Approx. Ownership</th>
                  <th style={{ textAlign: 'right' }}>% of 10% Pool</th>
                </tr>
              </thead>
              <tbody>
                {SUGGESTED_INVESTMENT_AMOUNTS.map((amt) => {
                  const row = calculateInvestmentAllocation(amt);
                  const isActive = numericAmount === amt;
                  return (
                    <tr
                      key={amt}
                      onClick={() => setRawInput(String(amt))}
                      className={isActive ? 'inv-row-highlight' : ''}
                      style={{ cursor: 'pointer' }}
                    >
                      <td className="inv-tabular" style={{ fontWeight: 800, color: '#064E3B' }}>
                        {formatNairaExact(amt)}
                      </td>
                      <td className="inv-tabular" style={{ textAlign: 'right', color: '#5F736B' }}>
                        {formatExactSharesRatio(row.exactIndicativeShares)}
                      </td>
                      <td className="inv-tabular" style={{ textAlign: 'right', fontWeight: 700 }}>
                        {row.wholeShares.toLocaleString('en-NG')} shares
                      </td>
                      <td className="inv-tabular" style={{ textAlign: 'right', color: row.unallocatedCashBalanceNaira > 0 ? '#8F6D22' : '#5F736B', fontWeight: row.unallocatedCashBalanceNaira > 0 ? 700 : 500 }}>
                        {formatNairaExact(row.unallocatedCashBalanceNaira)}
                      </td>
                      <td className="inv-tabular" style={{ textAlign: 'right', fontWeight: 800, color: '#056B4B' }}>
                        {formatOwnershipPct(row.exactOwnershipPct)}
                      </td>
                      <td className="inv-tabular" style={{ textAlign: 'right', color: '#334840', fontWeight: 600 }}>
                        {formatOwnershipPct(row.allocationConsumedPct)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
