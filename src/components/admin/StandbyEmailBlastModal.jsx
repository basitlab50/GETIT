import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mail, Send, CheckCircle2, AlertTriangle, X, Search, Plus, Check, Link2 } from 'lucide-react';
import { getGatewayConfig } from '../../services/otpDispatchService';

const DEFAULT_BOOKING_LINK = 'https://calendar.app.google/hkLxya7UMBtQV8Uq9';
const DEFAULT_SUBJECT = 'Action Required: Book Your GETIT 1-on-1 Virtual Interview Appointment';
const DEFAULT_BODY = `Dear {{name}},

Congratulations! You have been selected to proceed to a 1-on-1 virtual interview with the GETIT Nigeria Executive Recruitment Desk.

To secure your appointment, please click the "Book & Join 1-on-1 Interview (Google Meet)" button below and select an available date and time slot that works best for you.

Important Notes:
• Time slots are allocated on a first-come, first-served basis, so please book as soon as possible.
• Immediately after booking, Google Calendar will send your confirmation email with your private Google Meet link.
• Please join the meeting 2–3 minutes before your scheduled time from a quiet place with a stable internet connection.

We look forward to speaking with you!

Warm regards,
GETIT Executive Management & Recruitment Desk
https://getitng.com`;

const REJECTION_SUBJECT = 'Update on Your GETIT Management Role Application';
const REJECTION_BODY = `Dear {{name}},

Thank you for your interest in joining GETIT and for taking the time to participate in our recruitment process for the Management Role.

After carefully reviewing your application and considering the requirements of the position, we regret to inform you that you have not been selected to proceed to the next stage of recruitment.

This was a competitive selection process, and we appreciate the time, effort, and interest you demonstrated throughout the process.

We encourage you to keep an eye out for future opportunities at GETIT, as there may be other positions that better match your experience and qualifications.

We wish you every success in your career and future endeavours.

Kind regards,
GETIT Recruitment Team`;

const DEFAULT_BUTTON_LABEL = '👉 Book & Join 1-on-1 Interview (Google Meet)';

function buildBrandedHtml(
  personalizedBody,
  subject,
  { includeButton = false, buttonUrl = '', buttonLabel = DEFAULT_BUTTON_LABEL, isRejection = false } = {}
) {
  const escaped = String(personalizedBody || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const paragraphs = escaped
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px 0;line-height:1.65;color:#1E293B;font-size:15px;">${p.replace(/\n/g, '<br/>')}</p>`)
    .join('');

  const cleanButtonUrl = String(buttonUrl || '').trim();
  const safeButtonLabel = String(buttonLabel || DEFAULT_BUTTON_LABEL)
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const bookingBlock =
    !includeButton || !cleanButtonUrl
      ? ''
      : `
        <div style="margin-top:22px; padding:20px; border-radius:14px; background:#F0FDFA; border:2px solid #059669; text-align:center;">
          <a href="${cleanButtonUrl}" target="_blank" rel="noreferrer" style="display:inline-block; background:#059669; color:#FFFFFF; font-weight:900; font-size:14.5px; padding:13px 26px; border-radius:10px; text-decoration:none;">
            ${safeButtonLabel}
          </a>
          <div style="font-size:11.5px; color:#065F46; margin-top:10px; word-break:break-all;">
            Or copy this link: <a href="${cleanButtonUrl}" target="_blank" rel="noreferrer" style="color:#047857; font-weight:700;">${cleanButtonUrl}</a>
          </div>
        </div>`;

  const footerNote = isRejection
    ? 'Sent officially by GETIT Nigeria Recruitment Team (careers@getitng.com).'
    : 'Sent officially by GETIT Nigeria Desk (careers@getitng.com).';

  return `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background:#F1F5F9; padding:28px 16px;">
    <div style="max-width:600px; margin:0 auto; background:#FFFFFF; border-radius:16px; overflow:hidden; border:1px solid #E2E8F0; box-shadow:0 8px 24px rgba(15,23,42,0.08);">
      <div style="background:linear-gradient(135deg, #042F2E 0%, #0F766E 100%); padding:26px 28px; color:#FFFFFF;">
        <div style="font-size:11px; font-weight:800; letter-spacing:1.4px; color:#5EEAD4; text-transform:uppercase;">GETIT NIGERIA • EXECUTIVE RECRUITMENT</div>
        <h1 style="margin:6px 0 0 0; font-size:20px; font-weight:900; line-height:1.3;">${subject.replace(/</g, '&lt;')}</h1>
      </div>
      <div style="padding:26px 28px;">
        ${paragraphs}
        ${bookingBlock}
      </div>
      <div style="padding:16px 28px; background:#F8FAFC; border-top:1px solid #E2E8F0; font-size:11.5px; color:#64748B;">
        ${footerNote}
      </div>
    </div>
  </div>`;
}

const RECIPIENT_GROUPS = [
  { id: 'STANDBY', label: '⏳ Standby' },
  { id: 'SECOND_STANDBY', label: '⏳ Second Standby' },
  { id: 'SHORTLISTED', label: '⭐ Shortlisted for 1-on-1 Interview' },
  { id: 'SELECTED', label: '✅ Selected' },
  { id: 'APPROVED_ONBOARDED', label: '✓ Approved & Onboarded' },
  { id: 'REJECTED', label: '✕ Rejected' },
  { id: 'PENDING_REVIEW', label: '● Pending Review' },
  { id: 'ALL', label: '📋 All Applicants' },
  { id: 'CUSTOM', label: '✨ Custom (Search & Add Anyone)' },
];

export default function StandbyEmailBlastModal({
  isOpen,
  onClose,
  standbyApplicants = [],
  allApplicants = [],
  extraContacts = [],
  initialTargetGroup = 'STANDBY',
  defaultBookingUrl = DEFAULT_BOOKING_LINK,
  onBlastComplete,
}) {
  const sourcePool = useMemo(() => {
    const all = Array.isArray(allApplicants) && allApplicants.length > 0 ? allApplicants : standbyApplicants;
    return (Array.isArray(all) ? all : []).filter((a) => a && a.email && String(a.email).includes('@'));
  }, [allApplicants, standbyApplicants]);

  const [manualCustomRecipients, setManualCustomRecipients] = useState([]);

  // Combined deduplicated directory of ALL emails (all applicants + staff/managers/agents + manually added)
  const allContactsPool = useMemo(() => {
    const seen = new Set();
    const list = [];
    const pushItem = (raw, fallbackSource) => {
      if (!raw || !raw.email) return;
      const emailClean = String(raw.email).trim();
      if (!emailClean.includes('@')) return;
      const key = emailClean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push({
        id: raw.id || `contact_${key}`,
        fullName: raw.fullName || raw.name || emailClean.split('@')[0],
        email: emailClean,
        status: raw.status || fallbackSource,
        sourceTag: raw.role || raw.status || fallbackSource,
      });
    };
    sourcePool.forEach((a) => pushItem(a, 'Applicant'));
    (Array.isArray(extraContacts) ? extraContacts : []).forEach((c) => pushItem(c, 'Staff / Manager'));
    manualCustomRecipients.forEach((m) => pushItem(m, 'Manual'));
    return list;
  }, [sourcePool, extraContacts, manualCustomRecipients]);

  const [targetGroup, setTargetGroup] = useState(initialTargetGroup || 'STANDBY');

  const countForGroup = (groupId) => {
    if (groupId === 'CUSTOM') return allContactsPool.length;
    if (groupId === 'ALL') return sourcePool.length;
    return sourcePool.filter((a) => (a.status || 'PENDING_REVIEW') === groupId).length;
  };

  const validRecipients = useMemo(() => {
    if (targetGroup === 'CUSTOM') return allContactsPool;
    if (targetGroup === 'ALL') return sourcePool;
    return sourcePool.filter((a) => (a.status || 'PENDING_REVIEW') === targetGroup);
  }, [sourcePool, allContactsPool, targetGroup]);

  const activeGroupLabel =
    RECIPIENT_GROUPS.find((g) => g.id === targetGroup)?.label || 'Selected Recipients';

  const BLAST_HISTORY_KEY = 'getit_email_blast_status_v1';

  function loadBlastHistory() {
    try {
      const raw = localStorage.getItem(BLAST_HISTORY_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [bodyTemplate, setBodyTemplate] = useState(DEFAULT_BODY);
  const [includeActionButton, setIncludeActionButton] = useState(true);
  const [buttonLabel, setButtonLabel] = useState(DEFAULT_BUTTON_LABEL);
  const [bookingUrl, setBookingUrl] = useState(defaultBookingUrl || DEFAULT_BOOKING_LINK);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [customSearchQuery, setCustomSearchQuery] = useState('');
  const [blastHistory, setBlastHistory] = useState(() => loadBlastHistory());
  const [recipientStatusFilter, setRecipientStatusFilter] = useState('ALL'); // 'ALL' | 'FAILED' | 'UNSENT' | 'SENT'
  const [skipCountInput, setSkipCountInput] = useState('100');
  const [copiedFailedMsg, setCopiedFailedMsg] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResultMsg, setTestResultMsg] = useState('');
  const [progress, setProgress] = useState({ total: 0, sent: 0, failed: 0, currentName: '' });
  const [deliveryLogs, setDeliveryLogs] = useState([]);
  const wasOpenRef = useRef(false);

  const getHistoryKey = (grp, email) => `${grp}:${String(email || '').trim().toLowerCase()}`;

  const recordRecipientStatus = (grp, email, status, error = '') => {
    const k = getHistoryKey(grp, email);
    setBlastHistory((prev) => {
      const next = {
        ...prev,
        [k]: { status, error, at: new Date().toISOString() },
      };
      try {
        localStorage.setItem(BLAST_HISTORY_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const getRecipientDeliveryStatus = (cand) => {
    const rec = blastHistory[getHistoryKey(targetGroup, cand.email)];
    return rec?.status || 'UNSENT'; // 'sent' | 'failed' | 'UNSENT'
  };

  const getRecipientsForGroup = (grpId) => {
    if (grpId === 'CUSTOM') return allContactsPool;
    if (grpId === 'ALL') return sourcePool;
    return sourcePool.filter((a) => (a.status || 'PENDING_REVIEW') === grpId);
  };

  const applyTemplateForGroup = (grpId) => {
    if (grpId === 'REJECTED') {
      setSubject(REJECTION_SUBJECT);
      setBodyTemplate(REJECTION_BODY);
      setIncludeActionButton(false);
      setBookingUrl('');
    } else if (grpId === 'CUSTOM') {
      setSubject('Important Update from GETIT Nigeria');
      setBodyTemplate(`Dear {{name}},\n\n\n\nKind regards,\nGETIT Nigeria Team`);
      setIncludeActionButton(false);
      setButtonLabel('👉 Open Link');
      setBookingUrl('');
    } else {
      setSubject(DEFAULT_SUBJECT);
      setBodyTemplate(DEFAULT_BODY);
      setIncludeActionButton(true);
      setButtonLabel(DEFAULT_BUTTON_LABEL);
      setBookingUrl(defaultBookingUrl || DEFAULT_BOOKING_LINK);
    }
  };

  // Only initialize when modal transitions from closed -> open (NEVER wipe user's Clear All on parent re-renders!)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      const initGrp = initialTargetGroup || 'STANDBY';
      setTargetGroup(initGrp);
      applyTemplateForGroup(initGrp);
      setRecipientStatusFilter('ALL');
      setCustomSearchQuery('');
      setDeliveryLogs([]);
      setTestResultMsg('');
      setProgress({ total: 0, sent: 0, failed: 0, currentName: '' });
      const initialList = getRecipientsForGroup(initGrp);
      setSelectedIds(initGrp === 'CUSTOM' ? new Set() : new Set(initialList.map((r) => r.id)));
    } else if (!isOpen) {
      wasOpenRef.current = false;
    }
  }, [isOpen]);

  const handleGroupChange = (nextGrp) => {
    setTargetGroup(nextGrp);
    setRecipientStatusFilter('ALL');
    setCustomSearchQuery('');
    applyTemplateForGroup(nextGrp);
    const nextList = getRecipientsForGroup(nextGrp);
    setSelectedIds(nextGrp === 'CUSTOM' ? new Set() : new Set(nextList.map((r) => r.id)));
  };

  const handleAddManualEmail = (rawEmail) => {
    const clean = String(rawEmail || '').trim();
    if (!clean || !clean.includes('@') || !clean.includes('.')) return;
    const existing = allContactsPool.find((c) => c.email.toLowerCase() === clean.toLowerCase());
    if (existing) {
      setSelectedIds((prev) => new Set(prev).add(existing.id));
      setCustomSearchQuery('');
      return;
    }
    const newContact = {
      id: `manual_${Date.now()}_${clean.toLowerCase()}`,
      fullName: clean.split('@')[0],
      email: clean,
      status: 'CUSTOM',
      sourceTag: 'Manual Email',
    };
    setManualCustomRecipients((prev) => [newContact, ...prev]);
    setSelectedIds((prev) => new Set(prev).add(newContact.id));
    setCustomSearchQuery('');
  };

  if (!isOpen) return null;

  const toggleRecipient = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRecipients = validRecipients.filter((r) => selectedIds.has(r.id));

  const dispatchSingleEmail = async ({ to, fullName }) => {
    const cleanName = fullName || 'Applicant';
    const personalizedBody = bodyTemplate.replace(/\{\{\s*name\s*\}\}/gi, cleanName);
    const isRejection = targetGroup === 'REJECTED';
    const html = buildBrandedHtml(personalizedBody, subject, {
      includeButton: includeActionButton,
      buttonUrl: bookingUrl,
      buttonLabel: buttonLabel || DEFAULT_BUTTON_LABEL,
      isRejection,
    });

    const gw = getGatewayConfig();
    const res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: gw?.resendApiKey || undefined,
        from: 'GETIT Careers <careers@getitng.com>',
        to: [to.trim()],
        subject: subject.trim() || DEFAULT_SUBJECT,
        html,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || data?.error || `HTTP ${res.status}`);
    }
    return data;
  };

  const handleSendTestToSelf = async () => {
    setIsSendingTest(true);
    setTestResultMsg('');
    try {
      await dispatchSingleEmail({ to: 'basitlab50@gmail.com', fullName: 'Abdul Basit (Preview)' });
      setTestResultMsg('✅ Test preview email sent to basitlab50@gmail.com!');
    } catch (err) {
      setTestResultMsg(`❌ Test send failed: ${err?.message || err}`);
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleSendToAllSelected = async () => {
    if (selectedRecipients.length === 0 || isSending) return;
    const confirmed = window.confirm(
      `Send this email to ${selectedRecipients.length} selected recipient${selectedRecipients.length === 1 ? '' : 's'}?`
    );
    if (!confirmed) return;

    setIsSending(true);
    setDeliveryLogs([]);
    setProgress({ total: selectedRecipients.length, sent: 0, failed: 0, currentName: '' });

    let sentCount = 0;
    let failedCount = 0;

    for (const candidate of selectedRecipients) {
      setProgress({
        total: selectedRecipients.length,
        sent: sentCount,
        failed: failedCount,
        currentName: candidate.fullName,
      });

      try {
        await dispatchSingleEmail({ to: candidate.email, fullName: candidate.fullName });
        sentCount += 1;
        recordRecipientStatus(targetGroup, candidate.email, 'sent');
        setDeliveryLogs((prev) => [
          { id: candidate.id, name: candidate.fullName, email: candidate.email, ok: true },
          ...prev,
        ]);
      } catch (err) {
        failedCount += 1;
        recordRecipientStatus(targetGroup, candidate.email, 'failed', err?.message || 'Send failed');
        setDeliveryLogs((prev) => [
          {
            id: candidate.id,
            name: candidate.fullName,
            email: candidate.email,
            ok: false,
            error: err?.message || 'Send failed',
          },
          ...prev,
        ]);
      }

      setProgress({
        total: selectedRecipients.length,
        sent: sentCount,
        failed: failedCount,
        currentName: candidate.fullName,
      });

      // Safe 350ms spacing between Resend API calls to avoid rate-limit errors
      await new Promise((r) => setTimeout(r, 350));
    }

    setIsSending(false);
    if (typeof onBlastComplete === 'function') {
      onBlastComplete({ total: selectedRecipients.length, sent: sentCount, failed: failedCount, subject });
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10020,
        background: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '760px',
          maxHeight: '92vh',
          background: '#FFFFFF',
          borderRadius: '18px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
        }}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 100%)',
            color: '#FFFFFF',
            padding: '18px 22px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '1px', color: '#DDD6FE', textTransform: 'uppercase' }}>
              CANDIDATE EMAIL BROADCAST • RESEND VERIFIED (careers@getitng.com)
            </div>
            <h3 style={{ margin: '3px 0 0 0', fontSize: '18px', fontWeight: 900 }}>
              📧 Email {activeGroupLabel} ({selectedRecipients.length} of {validRecipients.length} Selected)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => !isSending && onClose()}
            disabled={isSending}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              border: 'none',
              background: 'rgba(255,255,255,0.18)',
              color: '#FFFFFF',
              cursor: isSending ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: '20px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Recipient Group Selector Dropdown */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              background: '#F5F3FF',
              border: '1.5px solid #C4B5FD',
            }}
          >
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 900, color: '#5B21B6', marginBottom: '6px' }}>
              🎯 Select Recipient Group to Email *
            </label>
            <select
              value={targetGroup}
              onChange={(e) => handleGroupChange(e.target.value)}
              disabled={isSending}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1.5px solid #8B5CF6',
                background: '#FFFFFF',
                fontSize: '13.5px',
                fontWeight: 800,
                color: '#1E1B4B',
                cursor: 'pointer',
                boxSizing: 'border-box',
              }}
            >
              {RECIPIENT_GROUPS.map((grp) => (
                <option key={grp.id} value={grp.id}>
                  {grp.label} ({countForGroup(grp.id)} {grp.id === 'CUSTOM' ? 'total emails available' : 'candidates with email'})
                </option>
              ))}
            </select>
          </div>

          {/* Subject */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#334155', marginBottom: '5px' }}>
              Email Subject Line *
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={isSending}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1.5px solid #CBD5E1',
                fontSize: '13px',
                fontWeight: 700,
                color: '#0F172A',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Action Button Toggle & Link Configuration */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              background: includeActionButton ? '#F0FDFA' : '#F8FAFC',
              border: includeActionButton ? '1.5px solid #5EEAD4' : '1.5px solid #E2E8F0',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '12.5px', fontWeight: 900, color: includeActionButton ? '#0F766E' : '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Link2 size={14} />
                  <span>Include Action Button in Email</span>
                </div>
                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                  {includeActionButton
                    ? 'ON — A clickable button with your link will appear inside the email.'
                    : 'OFF — Email will be sent as a clean message without a button.'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeActionButton}
                disabled={isSending}
                onClick={() => setIncludeActionButton((prev) => !prev)}
                style={{
                  width: '48px',
                  height: '26px',
                  borderRadius: '999px',
                  border: 'none',
                  background: includeActionButton ? '#059669' : '#CBD5E1',
                  position: 'relative',
                  cursor: isSending ? 'not-allowed' : 'pointer',
                  transition: 'background 0.2s ease',
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    top: '3px',
                    left: includeActionButton ? '25px' : '3px',
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    background: '#FFFFFF',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
                    transition: 'left 0.2s ease',
                  }}
                />
              </button>
            </div>

            {includeActionButton && (
              <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '9px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#065F46', marginBottom: '4px' }}>
                    Button Label Text
                  </label>
                  <input
                    type="text"
                    value={buttonLabel}
                    onChange={(e) => setButtonLabel(e.target.value)}
                    disabled={isSending}
                    placeholder="e.g. 👉 Book & Join 1-on-1 Interview (Google Meet)"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '9px',
                      border: '1.5px solid #99F6E4',
                      background: '#FFFFFF',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      color: '#042F2E',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: 800, color: '#065F46', marginBottom: '4px' }}>
                    Button Link (URL) *
                  </label>
                  <input
                    type="url"
                    value={bookingUrl}
                    onChange={(e) => setBookingUrl(e.target.value)}
                    disabled={isSending}
                    placeholder="Paste any link (https://calendar.app.google/... or https://...)"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '9px',
                      border: '1.5px solid #99F6E4',
                      background: '#FFFFFF',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      color: '#042F2E',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                {bookingUrl.trim() && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '2px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#065F46' }}>Email Button Preview:</span>
                    <span
                      style={{
                        display: 'inline-block',
                        background: '#059669',
                        color: '#FFFFFF',
                        fontSize: '11.5px',
                        fontWeight: 800,
                        padding: '6px 14px',
                        borderRadius: '8px',
                      }}
                    >
                      {buttonLabel.trim() || DEFAULT_BUTTON_LABEL}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Message Body */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
              <label style={{ fontSize: '12px', fontWeight: 800, color: '#334155' }}>
                Personalized Message Body *
              </label>
              <span style={{ fontSize: '11px', color: '#6D28D9', fontWeight: 700 }}>
                Tip: <code>{'{{name}}'}</code> is replaced automatically with each candidate's full name
              </span>
            </div>
            <textarea
              rows={8}
              value={bodyTemplate}
              onChange={(e) => setBodyTemplate(e.target.value)}
              disabled={isSending}
              style={{
                width: '100%',
                padding: '11px 12px',
                borderRadius: '10px',
                border: '1.5px solid #CBD5E1',
                fontSize: '13px',
                lineHeight: 1.55,
                color: '#0F172A',
                fontFamily: 'inherit',
                boxSizing: 'border-box',
                resize: 'vertical',
              }}
            />
          </div>

          {/* Recipient Picker: Custom Search-and-Add OR Group Checklist */}
          {targetGroup === 'CUSTOM' ? (
            (() => {
              const q = customSearchQuery.trim().toLowerCase();
              const filteredContacts = allContactsPool.filter((c) => {
                if (!q) return true;
                return (
                  (c.fullName || '').toLowerCase().includes(q) ||
                  (c.email || '').toLowerCase().includes(q) ||
                  (c.sourceTag || '').toLowerCase().includes(q)
                );
              });
              const looksLikeEmail = q.includes('@') && q.includes('.') && !q.includes(' ');
              const exactEmailExists = allContactsPool.some((c) => c.email.toLowerCase() === q);

              return (
                <div style={{ border: '1.5px solid #C4B5FD', borderRadius: '12px', padding: '12px', background: '#FAF5FF' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 900, color: '#5B21B6' }}>
                      ✨ Custom Recipients ({selectedRecipients.length} Added from {allContactsPool.length} Total Emails)
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => setSelectedIds(new Set(allContactsPool.map((r) => r.id)))}
                        style={{ fontSize: '11px', fontWeight: 800, color: '#0F766E', background: '#CCFBF1', border: 'none', padding: '4px 9px', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        Add All
                      </button>
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => setSelectedIds(new Set())}
                        style={{ fontSize: '11px', fontWeight: 800, color: '#475569', background: '#E2E8F0', border: 'none', padding: '4px 9px', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  {/* Selected Recipient Chips */}
                  {selectedRecipients.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                        marginBottom: '10px',
                        maxHeight: '90px',
                        overflowY: 'auto',
                        padding: '8px',
                        borderRadius: '8px',
                        background: '#FFFFFF',
                        border: '1px solid #DDD6FE',
                      }}
                    >
                      {selectedRecipients.map((r) => (
                        <span
                          key={r.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 8px',
                            borderRadius: '999px',
                            background: '#EDE9FE',
                            color: '#4C1D95',
                            fontSize: '11px',
                            fontWeight: 700,
                          }}
                        >
                          <span>{r.fullName} ({r.email})</span>
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() => toggleRecipient(r.id)}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: '#6D28D9',
                              cursor: 'pointer',
                              padding: 0,
                              fontWeight: 900,
                              fontSize: '12px',
                              lineHeight: 1,
                            }}
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Search & Add Bar */}
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '10px', alignItems: 'center' }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                      <Search
                        size={14}
                        style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}
                      />
                      <input
                        type="text"
                        value={customSearchQuery}
                        onChange={(e) => setCustomSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && looksLikeEmail) {
                            e.preventDefault();
                            handleAddManualEmail(customSearchQuery);
                          }
                        }}
                        disabled={isSending}
                        placeholder="Search any name or email (or type an email to add)..."
                        style={{
                          width: '100%',
                          padding: '9px 12px 9px 32px',
                          borderRadius: '9px',
                          border: '1.5px solid #A78BFA',
                          background: '#FFFFFF',
                          fontSize: '12.5px',
                          fontWeight: 600,
                          color: '#0F172A',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                    {looksLikeEmail && !exactEmailExists && (
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => handleAddManualEmail(customSearchQuery)}
                        style={{
                          padding: '9px 12px',
                          borderRadius: '9px',
                          border: 'none',
                          background: '#6D28D9',
                          color: '#FFFFFF',
                          fontSize: '11.5px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <Plus size={13} /> Add Email
                      </button>
                    )}
                  </div>

                  {/* Matching Emails List with + Add / ✓ Added Button */}
                  <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {filteredContacts.length === 0 ? (
                      <div style={{ fontSize: '12px', color: '#64748B', padding: '10px 4px', textAlign: 'center' }}>
                        No matching contacts found.{looksLikeEmail ? ' Click "+ Add Email" above to add it directly!' : ''}
                      </div>
                    ) : (
                      filteredContacts.slice(0, 120).map((cand) => {
                        const isAdded = selectedIds.has(cand.id);
                        return (
                          <div
                            key={cand.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              padding: '7px 10px',
                              borderRadius: '9px',
                              background: isAdded ? '#ECFDF5' : '#FFFFFF',
                              border: isAdded ? '1px solid #6EE7B7' : '1px solid #E2E8F0',
                            }}
                          >
                            <div style={{ overflow: 'hidden', flex: 1 }}>
                              <div style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {cand.fullName}{' '}
                                <span style={{ fontSize: '10px', fontWeight: 700, color: '#6D28D9', background: '#F3E8FF', padding: '1px 6px', borderRadius: '999px', marginLeft: '4px' }}>
                                  {cand.sourceTag}
                                </span>
                              </div>
                              <div style={{ fontSize: '11px', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {cand.email}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isSending}
                              onClick={() => toggleRecipient(cand.id)}
                              style={{
                                padding: '5px 11px',
                                borderRadius: '8px',
                                border: 'none',
                                background: isAdded ? '#059669' : '#6D28D9',
                                color: '#FFFFFF',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: isSending ? 'not-allowed' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                flexShrink: 0,
                              }}
                            >
                              {isAdded ? <><Check size={12} /> Added</> : <><Plus size={12} /> Add</>}
                            </button>
                          </div>
                        );
                      })
                    )}
                    {filteredContacts.length > 120 && (
                      <div style={{ fontSize: '11px', color: '#64748B', textAlign: 'center', padding: '4px' }}>
                        Showing first 120 of {filteredContacts.length} matches — type more in the search bar to narrow down.
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (() => {
            const failedList = validRecipients.filter((c) => getRecipientDeliveryStatus(c) === 'failed');
            const sentList = validRecipients.filter((c) => getRecipientDeliveryStatus(c) === 'sent');
            const unsentList = validRecipients.filter((c) => getRecipientDeliveryStatus(c) !== 'sent');

            const q = customSearchQuery.trim().toLowerCase();
            const displayedRecipients = validRecipients.filter((c) => {
              const st = getRecipientDeliveryStatus(c);
              if (recipientStatusFilter === 'FAILED' && st !== 'failed') return false;
              if (recipientStatusFilter === 'SENT' && st !== 'sent') return false;
              if (recipientStatusFilter === 'UNSENT' && st === 'sent') return false;
              if (q && !(c.fullName || '').toLowerCase().includes(q) && !(c.email || '').toLowerCase().includes(q)) {
                return false;
              }
              return true;
            });

            return (
              <div style={{ border: '1px solid #E2E8F0', borderRadius: '12px', padding: '12px', background: '#F8FAFC' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A' }}>
                    Recipients ({selectedRecipients.length} / {validRecipients.length} selected in {activeGroupLabel})
                  </span>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => setSelectedIds(new Set(validRecipients.map((r) => r.id)))}
                      style={{ fontSize: '11px', fontWeight: 800, color: '#0F766E', background: '#CCFBF1', border: 'none', padding: '4px 9px', borderRadius: '6px', cursor: 'pointer' }}
                    >
                      Select All
                    </button>
                    {failedList.length > 0 && (
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => {
                          setRecipientStatusFilter('FAILED');
                          setSelectedIds(new Set(failedList.map((r) => r.id)));
                        }}
                        style={{ fontSize: '11px', fontWeight: 800, color: '#B91C1C', background: '#FEE2E2', border: '1px solid #FCA5A5', padding: '4px 9px', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        ⚠️ Select Failed Only ({failedList.length})
                      </button>
                    )}
                    {unsentList.length > 0 && sentList.length > 0 && (
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => {
                          setRecipientStatusFilter('UNSENT');
                          setSelectedIds(new Set(unsentList.map((r) => r.id)));
                        }}
                        style={{ fontSize: '11px', fontWeight: 800, color: '#1D4ED8', background: '#DBEAFE', border: 'none', padding: '4px 9px', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        📭 Select Unsent ({unsentList.length})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => setSelectedIds(new Set())}
                      style={{ fontSize: '11px', fontWeight: 800, color: '#475569', background: '#E2E8F0', border: 'none', padding: '4px 9px', borderRadius: '6px', cursor: 'pointer' }}
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                {/* Status Separation Tabs: All | Failed | Not Sent Yet | Already Sent */}
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '10px' }}>
                  {[
                    { id: 'ALL', label: `All (${validRecipients.length})`, color: '#334155', bg: '#E2E8F0' },
                    { id: 'FAILED', label: `❌ Failed (${failedList.length})`, color: '#B91C1C', bg: '#FEE2E2' },
                    { id: 'UNSENT', label: `📭 Not Sent Yet (${unsentList.length})`, color: '#1D4ED8', bg: '#DBEAFE' },
                    { id: 'SENT', label: `✅ Already Sent (${sentList.length})`, color: '#15803D', bg: '#DCFCE7' },
                  ].map((tab) => {
                    const active = recipientStatusFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRecipientStatusFilter(tab.id)}
                        style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '4px 10px',
                          borderRadius: '999px',
                          border: active ? `1.5px solid ${tab.color}` : '1px solid #CBD5E1',
                          background: active ? tab.bg : '#FFFFFF',
                          color: active ? tab.color : '#475569',
                          cursor: 'pointer',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}

                  {failedList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          navigator?.clipboard?.writeText(failedList.map((c) => c.email).join(', '));
                          setCopiedFailedMsg('Copied!');
                          setTimeout(() => setCopiedFailedMsg(''), 2000);
                        } catch {}
                      }}
                      style={{
                        marginLeft: 'auto',
                        fontSize: '10.5px',
                        fontWeight: 800,
                        padding: '4px 9px',
                        borderRadius: '6px',
                        border: '1px solid #FCA5A5',
                        background: '#FFF1F2',
                        color: '#BE123C',
                        cursor: 'pointer',
                      }}
                    >
                      📋 {copiedFailedMsg || `Copy ${failedList.length} Failed Emails`}
                    </button>
                  )}
                </div>

                {/* Quota Resume Helper: Skip First N Already Sent & Select Remaining */}
                {validRecipients.length > 50 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                      padding: '8px 10px',
                      marginBottom: '10px',
                      borderRadius: '8px',
                      background: '#FFFBEB',
                      border: '1px solid #FDE68A',
                      fontSize: '11.5px',
                      color: '#78350F',
                    }}
                  >
                    <span style={{ fontWeight: 800 }}>⏭️ Hit Daily Quota? Skip first</span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, validRecipients.length - 1)}
                      value={skipCountInput}
                      onChange={(e) => setSkipCountInput(e.target.value)}
                      style={{
                        width: '62px',
                        padding: '3px 6px',
                        borderRadius: '6px',
                        border: '1px solid #F59E0B',
                        fontWeight: 800,
                        fontSize: '12px',
                        textAlign: 'center',
                      }}
                    />
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={() => {
                        const n = Math.max(0, Number(skipCountInput) || 100);
                        const remaining = validRecipients.slice(n);
                        setSelectedIds(new Set(remaining.map((r) => r.id)));
                        setRecipientStatusFilter('ALL');
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '6px',
                        border: 'none',
                        background: '#D97706',
                        color: '#FFFFFF',
                        fontSize: '11px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Select Remaining ({Math.max(0, validRecipients.length - (Number(skipCountInput) || 0))})
                    </button>
                  </div>
                )}

                {displayedRecipients.length === 0 ? (
                  <div style={{ fontSize: '12px', color: '#64748B', padding: '10px 0' }}>
                    No candidates in this filter view.
                  </div>
                ) : (
                  <div style={{ maxHeight: '165px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '6px' }}>
                    {displayedRecipients.map((cand) => {
                      const checked = selectedIds.has(cand.id);
                      const dStatus = getRecipientDeliveryStatus(cand);
                      return (
                        <label
                          key={cand.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '7px',
                            padding: '6px 8px',
                            borderRadius: '8px',
                            background: dStatus === 'failed' ? '#FEF2F2' : dStatus === 'sent' ? '#F0FDF4' : checked ? '#FFFFFF' : '#F1F5F9',
                            border: dStatus === 'failed' ? '1px solid #FCA5A5' : dStatus === 'sent' ? '1px solid #86EFAC' : checked ? '1px solid #C4B5FD' : '1px solid #E2E8F0',
                            fontSize: '11.5px',
                            cursor: isSending ? 'not-allowed' : 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isSending}
                            onChange={() => toggleRecipient(cand.id)}
                          />
                          <div style={{ overflow: 'hidden', flex: 1 }}>
                            <div style={{ fontWeight: 800, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {cand.fullName}
                            </div>
                            <div style={{ fontSize: '10.5px', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {cand.email}
                            </div>
                          </div>
                          {dStatus === 'sent' && (
                            <span style={{ fontSize: '9.5px', fontWeight: 900, color: '#15803D', background: '#DCFCE7', padding: '2px 6px', borderRadius: '999px', flexShrink: 0 }}>
                              ✅ Sent
                            </span>
                          )}
                          {dStatus === 'failed' && (
                            <span style={{ fontSize: '9.5px', fontWeight: 900, color: '#B91C1C', background: '#FEE2E2', padding: '2px 6px', borderRadius: '999px', flexShrink: 0 }}>
                              ❌ Failed
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Test send notice */}
          {testResultMsg && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: '8px',
                background: testResultMsg.startsWith('✅') ? '#ECFDF5' : '#FEF2F2',
                border: testResultMsg.startsWith('✅') ? '1px solid #10B981' : '1px solid #FCA5A5',
                color: testResultMsg.startsWith('✅') ? '#065F46' : '#991B1B',
                fontSize: '12px',
                fontWeight: 700,
              }}
            >
              {testResultMsg}
            </div>
          )}

          {/* Live Progress & Delivery Log */}
          {progress.total > 0 && (
            <div style={{ padding: '12px 14px', borderRadius: '12px', background: '#F0FDFA', border: '1.5px solid #0D9488' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', fontSize: '12px', fontWeight: 800, color: '#042F2E' }}>
                <span>
                  {isSending
                    ? `⏳ Sending to ${progress.currentName}... (${progress.sent + progress.failed} / ${progress.total})`
                    : `✅ Broadcast Complete — Sent: ${progress.sent} | Failed: ${progress.failed}`}
                </span>
                <span>{Math.round(((progress.sent + progress.failed) / progress.total) * 100)}%</span>
              </div>
              <div style={{ height: '8px', borderRadius: '999px', background: '#CCFBF1', overflow: 'hidden', marginBottom: '8px' }}>
                <div
                  style={{
                    width: `${Math.round(((progress.sent + progress.failed) / progress.total) * 100)}%`,
                    height: '100%',
                    background: '#0F766E',
                    transition: 'width 0.25s ease',
                  }}
                />
              </div>
              <div style={{ maxHeight: '110px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px' }}>
                {deliveryLogs.map((log) => (
                  <div key={log.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: log.ok ? '#065F46' : '#991B1B' }}>
                    {log.ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                    <strong>{log.name}</strong> ({log.email}) — {log.ok ? 'Sent' : `Failed: ${log.error}`}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '14px 22px',
            background: '#F8FAFC',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <button
            type="button"
            onClick={handleSendTestToSelf}
            disabled={isSending || isSendingTest}
            style={{
              padding: '9px 14px',
              borderRadius: '10px',
              background: '#FFFFFF',
              border: '1.5px solid #CBD5E1',
              color: '#334155',
              fontSize: '12px',
              fontWeight: 800,
              cursor: isSending || isSendingTest ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Mail size={14} />
            <span>{isSendingTest ? 'Sending Test...' : 'Send Test Preview to Myself'}</span>
          </button>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => !isSending && onClose()}
              disabled={isSending}
              style={{
                padding: '9px 16px',
                borderRadius: '10px',
                background: '#E2E8F0',
                border: 'none',
                color: '#334155',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: isSending ? 'not-allowed' : 'pointer',
              }}
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleSendToAllSelected}
              disabled={isSending || selectedRecipients.length === 0}
              style={{
                padding: '10px 18px',
                borderRadius: '10px',
                background: '#6D28D9',
                border: 'none',
                color: '#FFFFFF',
                fontSize: '12.5px',
                fontWeight: 900,
                cursor: isSending || selectedRecipients.length === 0 ? 'not-allowed' : 'pointer',
                opacity: isSending || selectedRecipients.length === 0 ? 0.65 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 4px 12px rgba(109, 40, 217, 0.35)',
              }}
            >
              <Send size={14} />
              <span>
                {isSending
                  ? `Sending (${progress.sent + progress.failed}/${progress.total})...`
                  : `Send Email to ${selectedRecipients.length} Selected Recipient${selectedRecipients.length === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
