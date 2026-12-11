import React, { useEffect, useMemo, useState } from 'react';
import { Mail, Send, CheckCircle2, AlertTriangle, X } from 'lucide-react';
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

function buildBrandedHtml(personalizedBody, subject, bookingUrl = '', isRejection = false) {
  const escaped = String(personalizedBody || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const paragraphs = escaped
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px 0;line-height:1.65;color:#1E293B;font-size:15px;">${p.replace(/\n/g, '<br/>')}</p>`)
    .join('');

  const cleanBookingUrl = String(bookingUrl || '').trim();
  const bookingBlock =
    isRejection || !cleanBookingUrl
      ? ''
      : `
        <div style="margin-top:22px; padding:20px; border-radius:14px; background:#F0FDFA; border:2px solid #059669; text-align:center;">
          <div style="font-size:12px; font-weight:800; color:#047857; text-transform:uppercase; letter-spacing:0.6px; margin-bottom:10px;">
            📅 Select Your Available 1-on-1 Interview Time
          </div>
          <a href="${cleanBookingUrl}" target="_blank" rel="noreferrer" style="display:inline-block; background:#059669; color:#FFFFFF; font-weight:900; font-size:14.5px; padding:13px 26px; border-radius:10px; text-decoration:none;">
            👉 Book &amp; Join 1-on-1 Interview (Google Meet)
          </a>
          <div style="font-size:11.5px; color:#065F46; margin-top:10px; word-break:break-all;">
            Or copy this link: <a href="${cleanBookingUrl}" target="_blank" rel="noreferrer" style="color:#047857; font-weight:700;">${cleanBookingUrl}</a>
          </div>
        </div>`;

  const footerNote = isRejection
    ? 'Sent officially by GETIT Nigeria Recruitment Team (careers@getitng.com).'
    : 'Sent officially by GETIT Nigeria Careers Desk (careers@getitng.com). Please do not share confidential interview links once received.';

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
  { id: 'APPROVED_ONBOARDED', label: '✓ Approved & Onboarded' },
  { id: 'REJECTED', label: '✕ Rejected' },
  { id: 'PENDING_REVIEW', label: '● Pending Review' },
  { id: 'ALL', label: '📋 All Applicants' },
];

export default function StandbyEmailBlastModal({
  isOpen,
  onClose,
  standbyApplicants = [],
  allApplicants = [],
  initialTargetGroup = 'STANDBY',
  defaultBookingUrl = DEFAULT_BOOKING_LINK,
  onBlastComplete,
}) {
  const sourcePool = useMemo(() => {
    const all = Array.isArray(allApplicants) && allApplicants.length > 0 ? allApplicants : standbyApplicants;
    return (Array.isArray(all) ? all : []).filter((a) => a && a.email && String(a.email).includes('@'));
  }, [allApplicants, standbyApplicants]);

  const [targetGroup, setTargetGroup] = useState(initialTargetGroup || 'STANDBY');

  const countForGroup = (groupId) => {
    if (groupId === 'ALL') return sourcePool.length;
    return sourcePool.filter((a) => (a.status || 'PENDING_REVIEW') === groupId).length;
  };

  const validRecipients = useMemo(() => {
    if (targetGroup === 'ALL') return sourcePool;
    return sourcePool.filter((a) => (a.status || 'PENDING_REVIEW') === targetGroup);
  }, [sourcePool, targetGroup]);

  const activeGroupLabel =
    RECIPIENT_GROUPS.find((g) => g.id === targetGroup)?.label || 'Selected Candidates';

  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [bodyTemplate, setBodyTemplate] = useState(DEFAULT_BODY);
  const [bookingUrl, setBookingUrl] = useState(defaultBookingUrl || DEFAULT_BOOKING_LINK);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [isSending, setIsSending] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResultMsg, setTestResultMsg] = useState('');
  const [progress, setProgress] = useState({ total: 0, sent: 0, failed: 0, currentName: '' });
  const [deliveryLogs, setDeliveryLogs] = useState([]);

  const applyTemplateForGroup = (grpId) => {
    if (grpId === 'REJECTED') {
      setSubject(REJECTION_SUBJECT);
      setBodyTemplate(REJECTION_BODY);
      setBookingUrl('');
    } else {
      setSubject(DEFAULT_SUBJECT);
      setBodyTemplate(DEFAULT_BODY);
      setBookingUrl(defaultBookingUrl || DEFAULT_BOOKING_LINK);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const initGrp = initialTargetGroup || 'STANDBY';
      setTargetGroup(initGrp);
      applyTemplateForGroup(initGrp);
      setDeliveryLogs([]);
      setTestResultMsg('');
      setProgress({ total: 0, sent: 0, failed: 0, currentName: '' });
    }
  }, [isOpen, initialTargetGroup, defaultBookingUrl]);

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(new Set(validRecipients.map((r) => r.id)));
    }
  }, [isOpen, validRecipients]);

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
    const html = buildBrandedHtml(personalizedBody, subject, isRejection ? '' : bookingUrl, isRejection);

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
      `Send this selection & interview alert email to ${selectedRecipients.length} Standby candidate(s)?`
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
        setDeliveryLogs((prev) => [
          { id: candidate.id, name: candidate.fullName, email: candidate.email, ok: true },
          ...prev,
        ]);
      } catch (err) {
        failedCount += 1;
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
              onChange={(e) => {
                const nextGrp = e.target.value;
                setTargetGroup(nextGrp);
                applyTemplateForGroup(nextGrp);
              }}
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
                  {grp.label} ({countForGroup(grp.id)} candidates with email)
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

          {/* 1-on-1 Interview Booking Link (Google Calendar Appointment Schedule / Calendly) */}
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#0F766E', marginBottom: '5px' }}>
              📅 1-on-1 Interview Booking Link (Google Calendar Appointment Schedule or Calendly)
            </label>
            <input
              type="url"
              value={bookingUrl}
              onChange={(e) => setBookingUrl(e.target.value)}
              disabled={isSending}
              placeholder="https://calendar.app.google/... or https://calendly.com/..."
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '10px',
                border: '1.5px solid #99F6E4',
                background: '#F0FDFA',
                fontSize: '12.5px',
                fontWeight: 700,
                color: '#042F2E',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>
              When filled, every email automatically includes a prominent <strong>&ldquo;Book &amp; Join 1-on-1 Interview (Google Meet)&rdquo;</strong> button.
            </div>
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

          {/* Recipient Checklist */}
          <div style={{ border: '1px solid #E2E8F0', borderRadius: '12px', padding: '12px', background: '#F8FAFC' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A' }}>
                Recipients ({selectedRecipients.length} / {validRecipients.length} Standby candidates with valid email)
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => setSelectedIds(new Set(validRecipients.map((r) => r.id)))}
                  style={{ fontSize: '11px', fontWeight: 800, color: '#0F766E', background: '#CCFBF1', border: 'none', padding: '4px 9px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Select All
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

            {validRecipients.length === 0 ? (
              <div style={{ fontSize: '12px', color: '#64748B', padding: '10px 0' }}>
                No Standby candidates with valid email addresses found yet.
              </div>
            ) : (
              <div style={{ maxHeight: '150px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '6px' }}>
                {validRecipients.map((cand) => {
                  const checked = selectedIds.has(cand.id);
                  return (
                    <label
                      key={cand.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '7px',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        background: checked ? '#FFFFFF' : '#F1F5F9',
                        border: checked ? '1px solid #C4B5FD' : '1px solid #E2E8F0',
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
                      <div style={{ overflow: 'hidden' }}>
                        <div style={{ fontWeight: 800, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {cand.fullName}
                        </div>
                        <div style={{ fontSize: '10.5px', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {cand.email}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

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
                  : `Send Email to ${selectedRecipients.length} Standby Candidate${selectedRecipients.length === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
