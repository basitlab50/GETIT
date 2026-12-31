import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Mail,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  UserCheck,
  MapPin,
  Phone,
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';
import {
  NIGERIA_STATES,
  validateInviteToken,
  requestActivationOtp,
  verifyActivationOtpAndLookupProfile,
  completePartnerAccountActivation,
} from '../../services/partnerOnboardingService';
import { extractStateCode } from '../../utils/referralCodeUtils';

/**
 * Standalone Smartphone-Ready Partner Self-Activation Page (/activate?token=...)
 * Step 1: Enter registered email (or pre-filled from invite) -> Send 6-digit Email OTP
 * Step 2: Verify 6-digit Email OTP -> Auto-pull saved profile from Supabase
 * Step 3: Confirm Name, Phone, State & Physical Address -> Set Password -> Auto-generate MG-/AG- ID -> Redirect to Login
 */
export default function PartnerActivationPage({ onGoToLogin }) {
  const [step, setStep] = useState(1); // 1 = Email | 2 = OTP | 3 = Confirm & Password | 4 = Success
  const [inviteToken, setInviteToken] = useState('');
  const [inviteMeta, setInviteMeta] = useState(null);
  const [tokenLoading, setTokenLoading] = useState(true);
  const [tokenError, setTokenError] = useState('');

  const [emailInput, setEmailInput] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [profile, setProfile] = useState(null);
  const [formData, setFormData] = useState({
    fullName: '',
    phone: '',
    state: 'FCT Abuja',
    city: '',
    address: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activatedResult, setActivatedResult] = useState(null);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Activate Your GETIT Partner Account • Regional Managers & Field Agents';
    const params = new URLSearchParams(window.location.search);
    const tok = params.get('token') || '';
    const preEmail = params.get('email') || '';
    setInviteToken(tok);
    if (preEmail) setEmailInput(preEmail);

    if (!tok) {
      setTokenLoading(false);
      return () => {
        document.title = prevTitle;
      };
    }

    let cancelled = false;
    validateInviteToken(tok)
      .then((inv) => {
        if (cancelled) return;
        setInviteMeta(inv);
        if (inv?.email) setEmailInput(inv.email);
      })
      .catch((err) => {
        if (cancelled) return;
        setTokenError(err?.message || 'Invalid or expired invite link.');
      })
      .finally(() => {
        if (!cancelled) setTokenLoading(false);
      });

    return () => {
      cancelled = true;
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Please enter the email address you used during registration.');
      return;
    }
    setBusy(true);
    try {
      const res = await requestActivationOtp({ email: cleanEmail, token: inviteToken });
      setMaskedEmail(res.maskedEmail || cleanEmail);
      setResendCooldown(45);
      setStep(2);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanOtp = otpInput.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit verification code from your email.');
      return;
    }
    setBusy(true);
    try {
      const res = await verifyActivationOtpAndLookupProfile({
        email: emailInput.trim().toLowerCase(),
        otpCode: cleanOtp,
        token: inviteToken,
      });
      const p = res.profile;
      setProfile(p);
      setFormData({
        fullName: p.fullName || '',
        phone: p.phone || '',
        state: p.state || 'FCT Abuja',
        city: p.city || '',
        address: p.address || '',
        password: '',
        confirmPassword: '',
      });
      setStep(3);
    } catch (err) {
      setErrorMsg(err?.message || 'Verification failed. Please check the code and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleActivateAccount = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (formData.password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter carefully.');
      return;
    }
    setBusy(true);
    try {
      const res = await completePartnerAccountActivation({
        email: profile.email,
        fullName: formData.fullName,
        phone: formData.phone,
        state: formData.state,
        city: formData.city,
        address: formData.address,
        password: formData.password,
        role: profile.role,
        managerStaffId: profile.managerStaffId,
        managerName: profile.managerName,
        position: profile.position,
        department: profile.department,
        enrollmentId: profile.enrollmentId,
        inviteId: profile.inviteId,
        inviteToken: profile.inviteToken,
      });
      setActivatedResult(res);
      setStep(4);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not complete account activation.');
    } finally {
      setBusy(false);
    }
  };

  const goToLoginWithEmail = (em) => {
    const targetEmail = em || activatedResult?.staffAccount?.email || emailInput.trim().toLowerCase();
    if (typeof window !== 'undefined') {
      const q = targetEmail ? `/?email=${encodeURIComponent(targetEmail)}&activated=1` : '/';
      window.history.pushState({}, '', q);
      window.dispatchEvent(new CustomEvent('getit:navigate', { detail: { path: '/' } }));
    } else if (onGoToLogin) {
      onGoToLogin();
    }
  };

  const livePreviewPrefix = profile
    ? profile.role === 'MANAGER'
      ? `MG-${extractStateCode(formData.state)}-XXX`
      : profile.role === 'AGENT'
      ? `AG-${extractStateCode(formData.state)}-XXX`
      : 'GET-0XX'
    : '';

  const roleDisplayLabel =
    (profile?.role || inviteMeta?.role) === 'AGENT'
      ? 'Field Acquisition Agent'
      : (profile?.role || inviteMeta?.role) === 'STAFF'
      ? 'GETIT Operations Staff'
      : 'Regional Operations Manager';

  const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    borderRadius: '12px',
    border: '1.5px solid #D9D2C5',
    background: '#FBF8F3',
    color: '#0F1D17',
    fontSize: '15px',
    fontFamily: 'inherit',
    outline: 'none',
    boxSizing: 'border-box',
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: 'linear-gradient(145deg, #042E23 0%, #064E3B 55%, #056B4B 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px',
        fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          background: '#FFFFFF',
          borderRadius: '26px',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.35)',
          overflow: 'hidden',
          border: '1px solid rgba(233, 216, 170, 0.45)',
        }}
      >
        {/* Branded Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #04382B 0%, #064E3B 100%)',
            padding: '24px 24px 20px',
            color: '#FFFFFF',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  background: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  flexShrink: 0,
                }}
              >
                <img
                  src="/getit-logo-transparent.png"
                  alt="GETIT Logo"
                  style={{ width: '34px', height: '34px', objectFit: 'contain' }}
                />
              </div>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.12em', color: '#F3D992', textTransform: 'uppercase' }}>
                  GETIT Partner Portal
                </div>
                <h1 style={{ margin: '2px 0 0', fontSize: '19px', fontWeight: 900, color: '#FFFFFF', fontFamily: "'Outfit', sans-serif" }}>
                  Account Setup &amp; Activation
                </h1>
              </div>
            </div>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: '999px',
                background: 'rgba(243, 217, 146, 0.16)',
                border: '1px solid rgba(243, 217, 146, 0.4)',
                color: '#F3D992',
              }}
            >
              Step {Math.min(step, 3)} / 3
            </span>
          </div>

          {/* Step Indicator Bar */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', marginTop: '16px' }}>
            {['1. Email', '2. Email OTP', '3. Confirm & Password'].map((label, idx) => {
              const sNum = idx + 1;
              const active = step >= sNum;
              return (
                <div key={label}>
                  <div
                    style={{
                      height: '4px',
                      borderRadius: '999px',
                      background: active ? '#F3D992' : 'rgba(255,255,255,0.2)',
                      marginBottom: '5px',
                    }}
                  />
                  <div style={{ fontSize: '10px', fontWeight: active ? 800 : 600, color: active ? '#FFFFFF' : 'rgba(255,255,255,0.55)' }}>
                    {label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '24px' }}>
          {tokenLoading ? (
            <div style={{ textAlign: 'center', padding: '36px 12px', color: '#475569', fontSize: '14px' }}>
              Verifying your official GETIT invitation link...
            </div>
          ) : tokenError ? (
            <div style={{ textAlign: 'center', padding: '16px 6px' }}>
              <div
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '16px',
                  background: '#FEF2F2',
                  color: '#DC2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px',
                }}
              >
                <AlertTriangle size={28} />
              </div>
              <h2 style={{ fontSize: '18px', fontWeight: 900, color: '#0F172A', margin: '0 0 8px' }}>
                Activation Link Unavailable
              </h2>
              <p style={{ fontSize: '13.5px', color: '#475569', lineHeight: 1.6, margin: '0 0 20px' }}>
                {tokenError}
              </p>
              <button
                type="button"
                onClick={() => goToLoginWithEmail('')}
                style={{
                  width: '100%',
                  padding: '13px',
                  borderRadius: '12px',
                  background: '#064E3B',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '13.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Go to GETIT Login →
              </button>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div
                  role="alert"
                  style={{
                    marginBottom: '16px',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: '#FEF2F2',
                    border: '1px solid #FECACA',
                    color: '#991B1B',
                    fontSize: '13px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                  }}
                >
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* STEP 1: ENTER REGISTERED EMAIL */}
              {step === 1 && (
                <form onSubmit={handleRequestOtp} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {inviteMeta && (
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        background: '#ECF7F2',
                        border: '1px solid #A7F3D0',
                        fontSize: '12.5px',
                        color: '#064E3B',
                      }}
                    >
                      <div style={{ fontWeight: 800 }}>
                        ✓ Official Invitation: {roleDisplayLabel}
                      </div>
                      <div style={{ marginTop: '2px', color: '#047857' }}>
                        Territory: <strong>{inviteMeta.stateOrTerritory}</strong>
                        {inviteMeta.managerName ? ` • Manager: ${inviteMeta.managerName}` : ''}
                      </div>
                    </div>
                  )}

                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: 900, color: '#064E3B', margin: '0 0 6px' }}>
                      Find Your Registered Profile
                    </h2>
                    <p style={{ fontSize: '13px', color: '#5F736B', margin: 0, lineHeight: 1.55 }}>
                      Enter the email address you registered with GETIT. We will send a 6-digit verification code to confirm your inbox and pull up your saved information.
                    </p>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 800, color: '#0F1D17', marginBottom: '6px' }}>
                      Registered Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="you@gmail.com"
                      style={inputStyle}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    style={{
                      width: '100%',
                      padding: '14px',
                      borderRadius: '13px',
                      background: 'linear-gradient(135deg, #064E3B 0%, #056B4B 100%)',
                      color: '#FFFFFF',
                      border: 'none',
                      fontSize: '14px',
                      fontWeight: 800,
                      cursor: busy ? 'not-allowed' : 'pointer',
                      opacity: busy ? 0.75 : 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                    }}
                  >
                    <Mail size={16} />
                    <span>{busy ? 'Searching & Sending OTP...' : 'Send 6-Digit Email OTP →'}</span>
                  </button>

                  <div style={{ textAlign: 'center', marginTop: '4px' }}>
                    <button
                      type="button"
                      onClick={() => goToLoginWithEmail('')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#064E3B',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline',
                      }}
                    >
                      Already activated? Sign in here
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: ENTER 6-DIGIT EMAIL OTP */}
              {step === 2 && (
                <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: 900, color: '#064E3B', margin: '0 0 6px' }}>
                      Enter Email Verification Code
                    </h2>
                    <p style={{ fontSize: '13px', color: '#5F736B', margin: 0, lineHeight: 1.55 }}>
                      We sent a 6-digit OTP to <strong>{maskedEmail || emailInput}</strong>. Enter it below to unlock and review your registered details.
                    </p>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 800, color: '#0F1D17', marginBottom: '6px' }}>
                      6-Digit Email OTP *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      style={{
                        ...inputStyle,
                        textAlign: 'center',
                        fontSize: '26px',
                        fontWeight: 900,
                        letterSpacing: '0.35em',
                        fontFamily: "'Outfit', monospace",
                      }}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    style={{
                      width: '100%',
                      padding: '14px',
                      borderRadius: '13px',
                      background: 'linear-gradient(135deg, #064E3B 0%, #056B4B 100%)',
                      color: '#FFFFFF',
                      border: 'none',
                      fontSize: '14px',
                      fontWeight: 800,
                      cursor: busy ? 'not-allowed' : 'pointer',
                      opacity: busy ? 0.75 : 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                    }}
                  >
                    <ShieldCheck size={17} />
                    <span>{busy ? 'Verifying Code...' : 'Verify OTP & Load My Details →'}</span>
                  </button>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setOtpInput('');
                        setErrorMsg('');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#64748B',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <ArrowLeft size={13} />
                      <span>Change Email</span>
                    </button>

                    <button
                      type="button"
                      disabled={resendCooldown > 0 || busy}
                      onClick={handleRequestOtp}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: resendCooldown > 0 ? '#94A3B8' : '#064E3B',
                        fontWeight: 800,
                        cursor: resendCooldown > 0 ? 'default' : 'pointer',
                      }}
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: CONFIRM AUTO-PULLED PROFILE, STATE & ADDRESS + SET PASSWORD */}
              {step === 3 && profile && (
                <form onSubmit={handleActivateAccount} style={{ display: 'flex', flexDirection: 'column', gap: '13px' }}>
                  <div
                    style={{
                      padding: '12px 14px',
                      borderRadius: '13px',
                      background: '#ECF7F2',
                      border: '1px solid #6EE7B7',
                      fontSize: '12.5px',
                      color: '#064E3B',
                    }}
                  >
                    <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <UserCheck size={15} />
                      <span>
                        {profile.pulledFromSystem
                          ? 'Profile Found & Pulled from GETIT System!'
                          : 'Email Verified! Complete Your Details Below'}
                      </span>
                    </div>
                    <div style={{ marginTop: '4px', fontSize: '12px', color: '#047857' }}>
                      Role: <strong>{roleDisplayLabel}</strong> • Auto ID Format: <strong>{livePreviewPrefix}</strong>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F1D17', marginBottom: '5px' }}>
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      placeholder="Your full legal name"
                      style={inputStyle}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F1D17', marginBottom: '5px' }}>
                        Verified Email ✓
                      </label>
                      <input
                        type="email"
                        disabled
                        value={profile.email}
                        style={{ ...inputStyle, background: '#F1F5F9', color: '#475569', fontSize: '13px' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F1D17', marginBottom: '5px' }}>
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="0803 000 0000"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F1D17', marginBottom: '5px' }}>
                        State *
                      </label>
                      <select
                        value={formData.state}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                        style={inputStyle}
                      >
                        {NIGERIA_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F1D17', marginBottom: '5px' }}>
                        City / Districts *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.city}
                        onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                        placeholder="e.g. Gwarinpa, Wuse 2"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F1D17', marginBottom: '5px' }}>
                      Physical / Residential Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="House / Plot number, street name, estate or landmark"
                      style={inputStyle}
                    />
                  </div>

                  <div style={{ borderTop: '1px solid #ECE6DA', paddingTop: '12px', marginTop: '2px' }}>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#064E3B', marginBottom: '5px' }}>
                      Create Account Password (min. 8 characters) *
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        placeholder="Create a strong password"
                        style={{ ...inputStyle, paddingRight: '42px' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        style={{
                          position: 'absolute',
                          right: '10px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: '#64748B',
                          cursor: 'pointer',
                        }}
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#064E3B', marginBottom: '5px' }}>
                      Confirm Password *
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      placeholder="Re-enter your password"
                      style={inputStyle}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    style={{
                      width: '100%',
                      marginTop: '4px',
                      padding: '14px',
                      borderRadius: '13px',
                      background: 'linear-gradient(135deg, #064E3B 0%, #056B4B 100%)',
                      color: '#FFFFFF',
                      border: 'none',
                      fontSize: '14px',
                      fontWeight: 800,
                      cursor: busy ? 'not-allowed' : 'pointer',
                      opacity: busy ? 0.75 : 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                    }}
                  >
                    <KeyRound size={16} />
                    <span>{busy ? 'Creating Account & ID...' : 'Confirm & Create My Account →'}</span>
                  </button>
                </form>
              )}

              {/* STEP 4: SUCCESS + OFFICIAL AUTO-GENERATED ID + REDIRECT TO LOGIN */}
              {step === 4 && activatedResult && (
                <div style={{ textAlign: 'center', padding: '8px 4px' }}>
                  <div
                    style={{
                      width: '60px',
                      height: '60px',
                      borderRadius: '18px',
                      background: '#ECF7F2',
                      color: '#064E3B',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      margin: '0 auto 14px',
                    }}
                  >
                    <CheckCircle2 size={34} />
                  </div>
                  <h2 style={{ fontSize: '21px', fontWeight: 900, color: '#064E3B', margin: '0 0 6px', fontFamily: "'Outfit', sans-serif" }}>
                    Account Created Successfully!
                  </h2>
                  <p style={{ fontSize: '13.5px', color: '#475569', margin: '0 0 18px', lineHeight: 1.55 }}>
                    Your official GETIT Partner ID has been automatically generated and emailed to <strong>{activatedResult.staffAccount.email}</strong>.
                  </p>

                  <div
                    style={{
                      background: 'linear-gradient(135deg, #04382B 0%, #064E3B 100%)',
                      borderRadius: '16px',
                      padding: '18px',
                      color: '#FFFFFF',
                      marginBottom: '18px',
                    }}
                  >
                    <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.12em', color: '#F3D992', textTransform: 'uppercase' }}>
                      Your Official GETIT Partner ID
                    </div>
                    <div style={{ fontSize: '28px', fontWeight: 900, letterSpacing: '0.06em', marginTop: '4px', fontFamily: "'Outfit', monospace" }}>
                      {activatedResult.staffId}
                    </div>
                    <div style={{ fontSize: '12px', color: '#A7F3D0', marginTop: '4px' }}>
                      {activatedResult.staffAccount.position} • {activatedResult.staffAccount.state}
                    </div>
                  </div>

                  <p style={{ fontSize: '12.5px', color: '#64748B', margin: '0 0 18px', lineHeight: 1.5 }}>
                    You can now sign in using your <strong>Email &amp; Password</strong> (with Email OTP verification) to access your dashboard.
                  </p>

                  <button
                    type="button"
                    onClick={() => goToLoginWithEmail(activatedResult.staffAccount.email)}
                    style={{
                      width: '100%',
                      padding: '14px',
                      borderRadius: '13px',
                      background: 'linear-gradient(135deg, #D4B05B 0%, #B89135 100%)',
                      color: '#091E16',
                      border: 'none',
                      fontSize: '14.5px',
                      fontWeight: 900,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                    }}
                  >
                    <span>Proceed to Login</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
