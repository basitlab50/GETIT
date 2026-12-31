import React, { useState, useEffect } from 'react';
import { Send, Copy, Check, X, Mail, AlertTriangle, CheckCircle2, Link2 } from 'lucide-react';
import { createPartnerInvite, NIGERIA_STATES } from '../../services/partnerOnboardingService';

/**
 * Reusable Modal for HQ Admin & Regional Managers to send self-activation Invite Links
 * Generates a single-use expiring /activate?token=... link saved in Supabase & emailed via /api/send-email.
 */
export default function SendPartnerInviteModal({
  isOpen,
  onClose,
  initialRole = 'MANAGER', // 'MANAGER' | 'AGENT' | 'STAFF'
  lockRole = false,
  initialEmail = '',
  initialFullName = '',
  initialPhone = '',
  initialState = 'FCT Abuja',
  initialDistricts = '',
  initialEnrollmentId = null,
  lockedManager = null, // { staffId, fullName, territoryName } when a Regional Manager invites their own Agent
  managersList = [],
  invitedByLabel = 'GETIT HQ',
  onInviteSent,
}) {
  const [role, setRole] = useState(initialRole);
  const [email, setEmail] = useState(initialEmail);
  const [fullName, setFullName] = useState(initialFullName);
  const [phone, setPhone] = useState(initialPhone);
  const [stateOrTerritory, setStateOrTerritory] = useState(initialState || 'FCT Abuja');
  const [assignedDistricts, setAssignedDistricts] = useState(initialDistricts || '');
  const [managerStaffId, setManagerStaffId] = useState(
    lockedManager?.staffId || managersList[0]?.staffId || ''
  );

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRole(initialRole || 'MANAGER');
    setEmail(initialEmail || '');
    setFullName(initialFullName || '');
    setPhone(initialPhone || '');
    setStateOrTerritory(initialState || lockedManager?.territoryName || 'FCT Abuja');
    setAssignedDistricts(initialDistricts || lockedManager?.assignedDistricts || '');
    setManagerStaffId(lockedManager?.staffId || managersList[0]?.staffId || '');
    setErrorMsg('');
    setResult(null);
    setCopied(false);
  }, [
    isOpen,
    initialRole,
    initialEmail,
    initialFullName,
    initialPhone,
    initialState,
    initialDistricts,
    lockedManager?.staffId,
    lockedManager?.territoryName,
  ]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const selectedMgr =
        lockedManager ||
        (managersList || []).find((m) => String(m.staffId) === String(managerStaffId)) ||
        null;

      const res = await createPartnerInvite({
        role,
        email,
        fullName,
        phone,
        stateOrTerritory,
        assignedDistricts,
        managerStaffId: role === 'AGENT' ? selectedMgr?.staffId || null : null,
        managerName: role === 'AGENT' ? selectedMgr?.fullName || null : null,
        enrollmentId: initialEnrollmentId || null,
        invitedBy: invitedByLabel,
      });

      setResult(res);
      if (onInviteSent) onInviteSent(res);
    } catch (err) {
      setErrorMsg(err?.message || 'Could not generate invite link.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(result.inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };

  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '10px',
    border: '1.5px solid #D9D2C5',
    background: '#FBF8F3',
    color: '#0F172A',
    fontSize: '13.5px',
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(4, 24, 18, 0.7)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '470px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: '#FFFFFF',
          borderRadius: '20px',
          boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
          overflowX: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #04382B 0%, #064E3B 100%)',
            padding: '18px 20px',
            color: '#FFFFFF',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.1em', color: '#F3D992', textTransform: 'uppercase' }}>
              Official Self-Onboarding Invite
            </div>
            <h3 style={{ margin: '2px 0 0', fontSize: '17px', fontWeight: 900, color: '#FFFFFF' }}>
              ✉️ Send Account Activation Link
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '20px' }}>
          {result ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  padding: '14px',
                  borderRadius: '13px',
                  background: '#ECFDF5',
                  border: '1px solid #6EE7B7',
                  color: '#065F46',
                  fontSize: '13px',
                }}
              >
                <div style={{ fontWeight: 900, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={16} />
                  <span>
                    {result.emailSent
                      ? `Invite Link Emailed to ${result.invite.email}!`
                      : 'Invite Link Generated & Saved!'}
                  </span>
                </div>
                <div style={{ marginTop: '4px', fontSize: '12px', color: '#047857' }}>
                  {result.emailSent
                    ? 'They can open the email link, verify their OTP, confirm their details & set their password — their MG-/AG- ID will be generated automatically.'
                    : `Email relay notice: ${result.emailError || 'copy and share the link directly via WhatsApp below.'}`}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#475569', marginBottom: '6px' }}>
                  Private Single-Use Activation Link (Valid 7 Days)
                </div>
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: '#F8FAFC',
                    border: '1px solid #CBD5E1',
                    fontSize: '12px',
                    color: '#0F172A',
                    wordBreak: 'break-all',
                    fontFamily: 'monospace',
                  }}
                >
                  {result.inviteUrl}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleCopy}
                  style={{
                    padding: '11px',
                    borderRadius: '11px',
                    background: '#064E3B',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '13px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copied ? 'Copied Link!' : 'Copy Link'}</span>
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Hello ${result.invite.fullName || ''}, your official GETIT ${
                      result.invite.role === 'MANAGER' ? 'Regional Manager' : 'Field Agent'
                    } account invitation is ready! Click here to verify your email with OTP, confirm your details, and set your password:\n\n${result.inviteUrl}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: '11px',
                    borderRadius: '11px',
                    background: '#16A34A',
                    color: '#FFFFFF',
                    textDecoration: 'none',
                    fontSize: '13px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <span>💬 Share WhatsApp</span>
                </a>
              </div>

              <button
                type="button"
                onClick={onClose}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '10px',
                  background: '#F1F5F9',
                  border: 'none',
                  color: '#334155',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {errorMsg && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: '#FEF2F2',
                    border: '1px solid #FECACA',
                    color: '#991B1B',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                  }}
                >
                  <AlertTriangle size={15} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {!lockRole && (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '5px' }}>
                    Invited Role *
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                    {[
                      { id: 'MANAGER', label: '🗺️ Manager' },
                      { id: 'AGENT', label: '📱 Field Agent' },
                      { id: 'STAFF', label: '🏛️ HQ Staff' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRole(opt.id)}
                        style={{
                          padding: '9px 6px',
                          borderRadius: '10px',
                          border: role === opt.id ? '2px solid #064E3B' : '1.5px solid #E2E8F0',
                          background: role === opt.id ? '#ECF7F2' : '#FFFFFF',
                          color: role === opt.id ? '#064E3B' : '#475569',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '4px' }}>
                  Recipient Email Address * (Used for Invite &amp; OTP)
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="partner@gmail.com"
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '4px' }}>
                    Full Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Auto-pulled if applied"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '4px' }}>
                    Phone (Optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0803 000 0000"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '4px' }}>
                    State / Territory *
                  </label>
                  <select
                    value={stateOrTerritory}
                    onChange={(e) => setStateOrTerritory(e.target.value)}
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
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '4px' }}>
                    Assigned Districts
                  </label>
                  <input
                    type="text"
                    value={assignedDistricts}
                    onChange={(e) => setAssignedDistricts(e.target.value)}
                    placeholder="e.g. Gwarinpa, Wuse 2"
                    style={inputStyle}
                  />
                </div>
              </div>

              {role === 'AGENT' && !lockedManager && (managersList || []).length > 0 && (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F172A', marginBottom: '4px' }}>
                    Reporting Regional Manager
                  </label>
                  <select
                    value={managerStaffId}
                    onChange={(e) => setManagerStaffId(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="">Central Operations HQ</option>
                    {managersList.map((m) => (
                      <option key={m.staffId} value={m.staffId}>
                        {m.fullName} — {m.territoryName} ({m.staffId})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {lockedManager && (
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#ECF7F2', border: '1px solid #A7F3D0', fontSize: '12px', color: '#065F46', fontWeight: 700 }}>
                  Linked automatically under Manager: <strong>{lockedManager.fullName} ({lockedManager.staffId})</strong>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                style={{
                  width: '100%',
                  marginTop: '4px',
                  padding: '13px',
                  borderRadius: '12px',
                  background: 'linear-gradient(135deg, #064E3B 0%, #056B4B 100%)',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '13.5px',
                  fontWeight: 800,
                  cursor: busy ? 'not-allowed' : 'pointer',
                  opacity: busy ? 0.75 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                }}
              >
                <Send size={15} />
                <span>{busy ? 'Sending Official Invite Email...' : 'Send Activation Link via Email →'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
