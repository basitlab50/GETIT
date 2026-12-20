import React, { useState, useEffect } from 'react';
import { Send, ShieldCheck, CheckCircle2, AlertTriangle, Lock } from 'lucide-react';
import {
  submitInvestorEnquiry,
  calculateInvestmentAllocation,
  formatNairaExact,
  formatOwnershipPct,
} from '../../services/investorService';

const COUNTRIES = [
  'Nigeria',
  'United Kingdom',
  'United States',
  'United Arab Emirates',
  'Canada',
  'Ghana',
  'South Africa',
  'Kenya',
  'Germany',
  'France',
  'Netherlands',
  'Saudi Arabia',
  'Qatar',
  'Singapore',
  'Other',
];

/**
 * Prospective Investor Enquiry Form
 * Validates fields, persists securely to Supabase, notifies admin@getitng.com,
 * and NEVER collects payment credentials or processes automatic share transfers.
 */
export default function InvestorEnquiryForm({ prefilledAmount = null }) {
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    country: 'Nigeria',
    customCountry: '',
    proposedAmount: prefilledAmount ? String(prefilledAmount) : '3000000',
    message: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedResult, setSubmittedResult] = useState(null);

  useEffect(() => {
    if (prefilledAmount && Number(prefilledAmount) > 0) {
      setForm((prev) => ({ ...prev, proposedAmount: String(Math.round(Number(prefilledAmount))) }));
    }
  }, [prefilledAmount]);

  const parsedAmount = Number(String(form.proposedAmount || '').replace(/[^\d]/g, '')) || 0;
  const previewCalc = calculateInvestmentAllocation(parsedAmount);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const resolvedCountry =
      form.country === 'Other' ? String(form.customCountry || '').trim() : form.country;

    if (!resolvedCountry) {
      setErrorMsg('Please specify your country.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitInvestorEnquiry({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        country: resolvedCountry,
        proposedAmount: parsedAmount,
        message: form.message,
      });
      setSubmittedResult(result);
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to submit enquiry. Please review your details and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submittedResult?.success) {
    const enq = submittedResult.enquiry;
    return (
      <div className="inv-form-card" style={{ borderColor: '#056B4B', borderWidth: '2px' }}>
        <div
          style={{
            width: '54px',
            height: '54px',
            borderRadius: '16px',
            background: '#ECF7F2',
            color: '#064E3B',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '18px',
          }}
        >
          <CheckCircle2 size={30} />
        </div>
        <h3 style={{ fontSize: '24px', fontWeight: 800, color: '#064E3B', margin: '0 0 8px' }}>
          Investment Enquiry Received
        </h3>
        <p style={{ fontSize: '14.5px', color: '#334840', margin: '0 0 20px' }}>
          Thank you, <strong>{enq.fullName}</strong>. Your enquiry has been securely recorded for review by GETIT's executive team.
        </p>

        <div
          style={{
            background: '#FBF8F3',
            border: '1px solid #E6E0D4',
            borderRadius: '14px',
            padding: '18px',
            display: 'grid',
            gap: '8px',
            fontSize: '13.5px',
            marginBottom: '20px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <span style={{ color: '#5F736B', fontWeight: 600 }}>Enquiry Reference</span>
            <strong className="inv-tabular" style={{ color: '#064E3B' }}>{enq.enquiryRef}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <span style={{ color: '#5F736B', fontWeight: 600 }}>Proposed Amount</span>
            <strong className="inv-tabular">{formatNairaExact(enq.proposedAmountNgn)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <span style={{ color: '#5F736B', fontWeight: 600 }}>Indicative Whole-Share Estimate</span>
            <strong className="inv-tabular">
              {enq.indicativeWholeShares.toLocaleString('en-NG')} shares ({formatOwnershipPct(enq.indicativeOwnershipPct)})
            </strong>
          </div>
          {enq.indicativeCashBalanceNgn > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
              <span style={{ color: '#5F736B', fontWeight: 600 }}>Corresponding Cash Balance</span>
              <strong className="inv-tabular" style={{ color: '#8F6D22' }}>
                {formatNairaExact(enq.indicativeCashBalanceNgn)}
              </strong>
            </div>
          )}
        </div>

        <p style={{ fontSize: '12.5px', color: '#5F736B', margin: '0 0 20px', lineHeight: 1.6 }}>
          Submission of this enquiry does not constitute a share purchase, payment, or binding allocation. An authorised GETIT representative will contact you via <strong>{enq.email}</strong> or <strong>{enq.phone}</strong> regarding verification, due diligence, and legal documentation.
        </p>

        <button
          type="button"
          className="inv-btn-outline"
          onClick={() => {
            setSubmittedResult(null);
            setForm((prev) => ({ ...prev, message: '' }));
          }}
        >
          Submit Another Enquiry
        </button>
      </div>
    );
  }

  return (
    <form className="inv-form-card" onSubmit={handleSubmit} noValidate>
      <div style={{ marginBottom: '22px' }}>
        <h3 style={{ fontSize: '22px', fontWeight: 800, color: '#064E3B', margin: '0 0 6px' }}>
          Register Investment Interest
        </h3>
        <p style={{ fontSize: '13.5px', color: '#5F736B', margin: 0 }}>
          Complete the enquiry form below to request further company information and due-diligence documentation.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          style={{
            marginBottom: '18px',
            padding: '12px 14px',
            borderRadius: '11px',
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#991B1B',
            fontSize: '13px',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'flex-start',
            gap: '9px',
          }}
        >
          <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="inv-form-grid">
        <div className="inv-field">
          <label className="inv-label" htmlFor="inv-full-name">
            Full Name *
          </label>
          <input
            id="inv-full-name"
            type="text"
            required
            className="inv-input"
            placeholder="e.g. Dr. Amina Bello"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          />
        </div>

        <div className="inv-field">
          <label className="inv-label" htmlFor="inv-email">
            Email Address *
          </label>
          <input
            id="inv-email"
            type="email"
            required
            className="inv-input"
            placeholder="name@company.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>

        <div className="inv-field">
          <label className="inv-label" htmlFor="inv-phone">
            Phone Number *
          </label>
          <input
            id="inv-phone"
            type="tel"
            required
            className="inv-input"
            placeholder="+234 803 000 0000"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>

        <div className="inv-field">
          <label className="inv-label" htmlFor="inv-country">
            Country *
          </label>
          <select
            id="inv-country"
            className="inv-select"
            value={form.country}
            onChange={(e) => setForm({ ...form, country: e.target.value })}
          >
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {form.country === 'Other' && (
          <div className="inv-field inv-field-full">
            <label className="inv-label" htmlFor="inv-custom-country">
              Specify Country *
            </label>
            <input
              id="inv-custom-country"
              type="text"
              required
              className="inv-input"
              placeholder="Enter your country of residence"
              value={form.customCountry}
              onChange={(e) => setForm({ ...form, customCountry: e.target.value })}
            />
          </div>
        )}

        <div className="inv-field inv-field-full">
          <label className="inv-label" htmlFor="inv-proposed-amount">
            Proposed Investment Amount (₦ Nigerian Naira) *
          </label>
          <input
            id="inv-proposed-amount"
            type="text"
            inputMode="numeric"
            required
            className="inv-input inv-tabular"
            placeholder="e.g. 3,000,000"
            value={parsedAmount > 0 ? parsedAmount.toLocaleString('en-NG') : ''}
            onChange={(e) =>
              setForm({ ...form, proposedAmount: e.target.value.replace(/[^\d]/g, '').slice(0, 12) })
            }
          />
          {parsedAmount >= 300 && (
            <div style={{ fontSize: '12px', color: '#056B4B', fontWeight: 700, marginTop: '2px' }}>
              Indicative whole-share estimate: {previewCalc.wholeShares.toLocaleString('en-NG')} shares ({formatOwnershipPct(previewCalc.wholeShareOwnershipPct)} ownership)
              {previewCalc.unallocatedCashBalanceNaira > 0
                ? ` • Cash balance: ${formatNairaExact(previewCalc.unallocatedCashBalanceNaira)}`
                : ''}
            </div>
          )}
        </div>

        <div className="inv-field inv-field-full">
          <label className="inv-label" htmlFor="inv-message">
            Brief Message
          </label>
          <textarea
            id="inv-message"
            rows={4}
            className="inv-textarea"
            placeholder="Share your investor profile, questions, preferred timeline, or due-diligence requests..."
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
          />
        </div>
      </div>

      {/* Security & No-Payment Notice */}
      <div
        style={{
          marginTop: '18px',
          padding: '12px 14px',
          borderRadius: '11px',
          background: '#FBF8F3',
          border: '1px solid #E6E0D4',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '9px',
          fontSize: '12px',
          color: '#5F736B',
          lineHeight: 1.55,
        }}
      >
        <Lock size={15} color="#064E3B" style={{ flexShrink: 0, marginTop: '2px' }} />
        <span>
          <strong>Enquiry Only — No Online Payment:</strong> Submitting this form registers your interest only. GETIT does not automatically transfer shares or accept payment through this page. Never share bank passwords, card details, or financial credentials.
        </span>
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="inv-btn-primary"
        style={{
          width: '100%',
          marginTop: '20px',
          padding: '15px 24px',
          fontSize: '14px',
          fontWeight: 800,
          letterSpacing: '0.07em',
          opacity: isSubmitting ? 0.75 : 1,
        }}
      >
        <Send size={16} />
        <span>{isSubmitting ? 'SUBMITTING ENQUIRY...' : 'SUBMIT INVESTMENT ENQUIRY'}</span>
      </button>

      <div
        style={{
          marginTop: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          fontSize: '11.5px',
          color: '#5F736B',
        }}
      >
        <ShieldCheck size={14} color="#056B4B" />
        <span>Encrypted submission • Accessible strictly to authorised GETIT administrators</span>
      </div>
    </form>
  );
}
