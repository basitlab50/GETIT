import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  ExternalLink,
  Copy,
  RefreshCw,
  Search,
  Download,
  Mail,
  Phone,
  Globe,
  CheckCircle2,
  Clock,
  FileText,
  Shield,
  ArrowUpRight,
  Database,
} from 'lucide-react';
import {
  fetchInvestorEnquiries,
  updateInvestorEnquiryStatus,
  formatNairaExact,
  formatOwnershipPct,
} from '../../services/investorService';

const STATUS_META = {
  NEW: { label: 'New Enquiry', bg: '#FEF3C7', color: '#92400E', border: '#FCD34D' },
  REVIEWING: { label: 'Under Review', bg: '#E0F2FE', color: '#0369A1', border: '#7DD3FC' },
  CONTACTED: { label: 'Contacted', bg: '#EDE9FE', color: '#5B21B6', border: '#C4B5FD' },
  NDA_SENT: { label: 'NDA / Diligence', bg: '#DCFCE7', color: '#065F46', border: '#6EE7B7' },
  ARCHIVED: { label: 'Archived', bg: '#F1F5F9', color: '#475569', border: '#CBD5E1' },
};

/**
 * Authorised Administrator Investor Relations & Enquiries Management Panel
 * Rendered inside AdminDashboard ONLY for authorised administrators (CEO / SUPER_ADMIN).
 */
export default function AdminInvestorEnquiriesView({
  activeStaff,
  onOpenInvestorPortal,
  onEnquiriesCountChange,
}) {
  const [enquiries, setEnquiries] = useState([]);
  const [primaryTableAvailable, setPrimaryTableAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState('REVIEWING');
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const showNotice = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const loadEnquiries = async () => {
    setLoading(true);
    try {
      const res = await fetchInvestorEnquiries();
      setEnquiries(res.enquiries || []);
      setPrimaryTableAvailable(Boolean(res.primaryTableAvailable));
      if (onEnquiriesCountChange) {
        onEnquiriesCountChange(
          (res.enquiries || []).filter((e) => !e.status || e.status === 'NEW').length
        );
      }
    } catch (err) {
      console.warn('[AdminInvestorEnquiries] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEnquiries();
  }, []);

  const filteredEnquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (statusFilter !== 'ALL' && (e.status || 'NEW') !== statusFilter) return false;
      if (!q) return true;
      return (
        String(e.fullName || '').toLowerCase().includes(q) ||
        String(e.email || '').toLowerCase().includes(q) ||
        String(e.phone || '').toLowerCase().includes(q) ||
        String(e.country || '').toLowerCase().includes(q) ||
        String(e.enquiryRef || '').toLowerCase().includes(q)
      );
    });
  }, [enquiries, searchQuery, statusFilter]);

  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => e.id === selectedId) || null,
    [enquiries, selectedId]
  );

  useEffect(() => {
    if (selectedEnquiry) {
      setNoteDraft(selectedEnquiry.adminNotes || '');
      setStatusDraft(selectedEnquiry.status || 'NEW');
    }
  }, [selectedEnquiry?.id]);

  const stats = useMemo(() => {
    const totalCount = enquiries.length;
    const newCount = enquiries.filter((e) => !e.status || e.status === 'NEW').length;
    const activeDiligenceCount = enquiries.filter((e) =>
      ['REVIEWING', 'CONTACTED', 'NDA_SENT'].includes(e.status)
    ).length;
    const totalProposedAmount = enquiries
      .filter((e) => e.status !== 'ARCHIVED')
      .reduce((sum, e) => sum + (Number(e.proposedAmountNgn) || 0), 0);
    return { totalCount, newCount, activeDiligenceCount, totalProposedAmount };
  }, [enquiries]);

  const handleSaveReview = async () => {
    if (!selectedEnquiry) return;
    setSavingUpdate(true);
    try {
      const updated = await updateInvestorEnquiryStatus(selectedEnquiry, {
        status: statusDraft,
        adminNotes: noteDraft,
        reviewedBy: `${activeStaff?.fullName || 'HQ Admin'} (${activeStaff?.staffId || 'GET-001'})`,
      });
      setEnquiries((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
      if (onEnquiriesCountChange) {
        const nextList = enquiries.map((e) => (e.id === updated.id ? updated : e));
        onEnquiriesCountChange(nextList.filter((e) => !e.status || e.status === 'NEW').length);
      }
      showNotice(`Updated ${updated.enquiryRef} to ${STATUS_META[updated.status]?.label || updated.status}`);
    } catch (err) {
      showNotice(`Update failed: ${err?.message || 'Error'}`);
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}/investors`;
    try {
      await navigator.clipboard.writeText(url);
      showNotice(`Copied Investor Portal link: ${url}`);
    } catch {
      showNotice(`Share link: ${url}`);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Reference',
      'Date',
      'Full Name',
      'Email',
      'Phone',
      'Country',
      'Proposed Amount (NGN)',
      'Whole Shares Est.',
      'Ownership %',
      'Status',
      'Message',
      'Admin Notes',
    ];
    const rows = filteredEnquiries.map((e) => [
      e.enquiryRef,
      e.createdAt ? new Date(e.createdAt).toLocaleString() : '',
      e.fullName,
      e.email,
      e.phone,
      e.country,
      e.proposedAmountNgn,
      e.indicativeWholeShares,
      e.indicativeOwnershipPct,
      e.status || 'NEW',
      (e.message || '').replace(/\r?\n/g, ' '),
      (e.adminNotes || '').replace(/\r?\n/g, ' '),
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `getit-investor-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Executive Investor Relations Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #04382B 0%, #064E3B 58%, #056B4B 100%)',
          borderRadius: '18px',
          padding: '24px 28px',
          color: '#FFFFFF',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '18px',
          boxShadow: '0 10px 30px rgba(4, 56, 43, 0.2)',
        }}
      >
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '11px', fontWeight: 800, letterSpacing: '0.12em', color: '#F3D992', textTransform: 'uppercase', marginBottom: '6px' }}>
            <Shield size={13} />
            <span>Authorised Executive Access Only • Investor Relations</span>
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: '23px', fontWeight: 800, color: '#FFFFFF' }}>
            GETIT Investor Portal &amp; Enquiries Console
          </h2>
          <p style={{ margin: 0, fontSize: '13.5px', color: 'rgba(255,255,255,0.82)', maxWidth: '640px' }}>
            Launch the standalone Investor Presentation at <strong>/investors</strong> or review incoming private investment enquiries saved in Supabase.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => onOpenInvestorPortal && onOpenInvestorPortal()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 18px',
              borderRadius: '11px',
              background: 'linear-gradient(135deg, #D4B05B 0%, #B89135 100%)',
              color: '#091E16',
              fontSize: '13px',
              fontWeight: 800,
              border: 'none',
              cursor: 'pointer',
            }}
          >
            <TrendingUp size={16} />
            <span>Open Investor Page (/investors)</span>
            <ArrowUpRight size={15} />
          </button>

          <a
            href="/investors"
            target="_blank"
            rel="noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 14px',
              borderRadius: '11px',
              background: 'rgba(255,255,255,0.1)',
              border: '1px solid rgba(255,255,255,0.28)',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            <ExternalLink size={14} />
            <span>New Tab</span>
          </a>

          <button
            type="button"
            onClick={handleCopyShareLink}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 14px',
              borderRadius: '11px',
              background: 'rgba(255,255,255,0.1)',
              border: '1px solid rgba(255,255,255,0.28)',
              color: '#FFFFFF',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Copy size={14} />
            <span>Copy Link</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div
          style={{
            padding: '11px 16px',
            borderRadius: '10px',
            background: '#ECFDF5',
            border: '1px solid #6EE7B7',
            color: '#065F46',
            fontSize: '13px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CheckCircle2 size={16} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
        <div style={{ background: '#FFFFFF', borderRadius: '14px', padding: '18px 20px', border: '1px solid #ECEEF1' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#6B7280', textTransform: 'uppercase' }}>Total Enquiries</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#064E3B', marginTop: '4px' }}>{stats.totalCount}</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>Recorded in Supabase</div>
        </div>
        <div style={{ background: '#FFFFFF', borderRadius: '14px', padding: '18px 20px', border: '1px solid #ECEEF1', borderLeft: '4px solid #C8A24A' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#8F6D22', textTransform: 'uppercase' }}>Indicative Interest (Active)</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#064E3B', marginTop: '4px' }}>
            {formatNairaExact(stats.totalProposedAmount)}
          </div>
          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>Of ₦300,000,000 proposed pool</div>
        </div>
        <div style={{ background: '#FFFFFF', borderRadius: '14px', padding: '18px 20px', border: '1px solid #ECEEF1', borderLeft: '4px solid #F59E0B' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#B45309', textTransform: 'uppercase' }}>Awaiting First Review</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#B45309', marginTop: '4px' }}>{stats.newCount}</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>Status: NEW</div>
        </div>
        <div style={{ background: '#FFFFFF', borderRadius: '14px', padding: '18px 20px', border: '1px solid #ECEEF1', borderLeft: '4px solid #056B4B' }}>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#056B4B', textTransform: 'uppercase' }}>Active Due Diligence</div>
          <div style={{ fontSize: '26px', fontWeight: 800, color: '#056B4B', marginTop: '4px' }}>{stats.activeDiligenceCount}</div>
          <div style={{ fontSize: '11.5px', color: '#6B7280' }}>Reviewing / Contacted / NDA</div>
        </div>
      </div>

      {/* Supabase Schema Status Info */}
      {!primaryTableAvailable && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '12px',
            background: '#FFFBEB',
            border: '1px solid #FCD34D',
            color: '#92400E',
            fontSize: '12.5px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <Database size={16} style={{ flexShrink: 0 }} />
          <span>
            <strong>Supabase Resilience Sync Active:</strong> Enquiries are currently persisting live to Supabase <code>audit_logs</code>. Run <code>supabase/create_investor_enquiries_table.sql</code> in your Supabase SQL Editor to enable the dedicated <code>investor_enquiries</code> table.
          </span>
        </div>
      )}

      {/* Search, Filter & Refresh Controls */}
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '16px',
          border: '1px solid #ECEEF1',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', flex: 1 }}>
            <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 260px', maxWidth: '380px' }}>
              <Search size={15} color="#6B7280" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search investor name, email, phone, ref..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px 9px 36px',
                  borderRadius: '10px',
                  border: '1px solid #E2E8F0',
                  fontSize: '13px',
                  background: '#F8FAFC',
                  color: '#111827',
                }}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{
                padding: '9px 12px',
                borderRadius: '10px',
                border: '1px solid #E2E8F0',
                fontSize: '13px',
                fontWeight: 600,
                background: '#FFFFFF',
                color: '#111827',
              }}
            >
              <option value="ALL">All Statuses ({enquiries.length})</option>
              {Object.entries(STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={loadEnquiries}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 13px',
                borderRadius: '10px',
                background: '#F3F4F6',
                border: '1px solid #E5E7EB',
                color: '#111827',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} />
              <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredEnquiries.length === 0}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 13px',
                borderRadius: '10px',
                background: '#064E3B',
                border: 'none',
                color: '#FFFFFF',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: filteredEnquiries.length === 0 ? 'not-allowed' : 'pointer',
                opacity: filteredEnquiries.length === 0 ? 0.5 : 1,
              }}
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Enquiries Table + Detail Inspector */}
        <div style={{ display: 'grid', gridTemplateColumns: selectedEnquiry ? '1.35fr 0.95fr' : '1fr', gap: '18px', alignItems: 'start' }}>
          <div style={{ overflowX: 'auto' }}>
            {loading ? (
              <div style={{ padding: '36px', textAlign: 'center', color: '#6B7280', fontSize: '13.5px' }}>
                Loading investor enquiries from Supabase...
              </div>
            ) : filteredEnquiries.length === 0 ? (
              <div style={{ padding: '40px 20px', textAlign: 'center', background: '#FBF8F3', borderRadius: '12px', border: '1px dashed #D6CFC2' }}>
                <FileText size={28} color="#064E3B" style={{ marginBottom: '10px', opacity: 0.7 }} />
                <div style={{ fontSize: '15px', fontWeight: 800, color: '#064E3B' }}>No Investor Enquiries Found</div>
                <div style={{ fontSize: '13px', color: '#6B7280', marginTop: '4px' }}>
                  Enquiries submitted via <strong>/investors</strong> appear here automatically for executive review.
                </div>
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', borderBottom: '2px solid #E2E8F0', textAlign: 'left' }}>
                    <th style={{ padding: '11px 12px', fontSize: '11px', color: '#64748B', textTransform: 'uppercase' }}>Investor</th>
                    <th style={{ padding: '11px 12px', fontSize: '11px', color: '#64748B', textTransform: 'uppercase' }}>Country</th>
                    <th style={{ padding: '11px 12px', fontSize: '11px', color: '#64748B', textTransform: 'uppercase', textAlign: 'right' }}>Proposed Amount</th>
                    <th style={{ padding: '11px 12px', fontSize: '11px', color: '#64748B', textTransform: 'uppercase', textAlign: 'right' }}>Whole Shares</th>
                    <th style={{ padding: '11px 12px', fontSize: '11px', color: '#64748B', textTransform: 'uppercase' }}>Status</th>
                    <th style={{ padding: '11px 12px', fontSize: '11px', color: '#64748B', textTransform: 'uppercase' }}>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEnquiries.map((enq) => {
                    const meta = STATUS_META[enq.status] || STATUS_META.NEW;
                    const isSelected = selectedId === enq.id;
                    return (
                      <tr
                        key={enq.id}
                        onClick={() => setSelectedId(enq.id)}
                        style={{
                          borderBottom: '1px solid #F1F5F9',
                          background: isSelected ? '#ECF7F2' : 'transparent',
                          cursor: 'pointer',
                        }}
                      >
                        <td style={{ padding: '12px' }}>
                          <div style={{ fontWeight: 800, color: '#0F172A' }}>{enq.fullName}</div>
                          <div style={{ fontSize: '11.5px', color: '#64748B' }}>{enq.email}</div>
                          <div style={{ fontSize: '10.5px', color: '#056B4B', fontWeight: 700 }}>{enq.enquiryRef}</div>
                        </td>
                        <td style={{ padding: '12px', color: '#334155', fontWeight: 600 }}>{enq.country}</td>
                        <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, color: '#064E3B' }}>
                          {formatNairaExact(enq.proposedAmountNgn)}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'right', color: '#334155' }}>
                          <div style={{ fontWeight: 700 }}>{Number(enq.indicativeWholeShares || 0).toLocaleString('en-NG')}</div>
                          <div style={{ fontSize: '11px', color: '#64748B' }}>{formatOwnershipPct(enq.indicativeOwnershipPct)}</div>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: 800,
                              background: meta.bg,
                              color: meta.color,
                              border: `1px solid ${meta.border}`,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td style={{ padding: '12px', fontSize: '11.5px', color: '#64748B', whiteSpace: 'nowrap' }}>
                          <Clock size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                          {enq.createdAt ? new Date(enq.createdAt).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Right: Selected Enquiry Review Panel */}
          {selectedEnquiry && (
            <div
              style={{
                background: '#FBF8F3',
                border: '1px solid #E6E0D4',
                borderRadius: '14px',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: '#8F6D22' }}>{selectedEnquiry.enquiryRef}</div>
                  <h3 style={{ margin: '2px 0 0', fontSize: '18px', fontWeight: 800, color: '#064E3B' }}>
                    {selectedEnquiry.fullName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '5px 9px', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Close
                </button>
              </div>

              <div style={{ display: 'grid', gap: '7px', fontSize: '13px', color: '#1E293B' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Mail size={14} color="#064E3B" />
                  <a href={`mailto:${selectedEnquiry.email}`} style={{ color: '#064E3B', fontWeight: 700 }}>
                    {selectedEnquiry.email}
                  </a>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Phone size={14} color="#064E3B" />
                  <a href={`tel:${selectedEnquiry.phone}`} style={{ color: '#0F172A', fontWeight: 600 }}>
                    {selectedEnquiry.phone}
                  </a>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Globe size={14} color="#064E3B" />
                  <span>{selectedEnquiry.country}</span>
                </div>
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '10px', padding: '12px 14px', border: '1px solid #E6E0D4', fontSize: '12.5px', display: 'grid', gap: '5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748B' }}>Proposed Investment:</span>
                  <strong style={{ color: '#064E3B' }}>{formatNairaExact(selectedEnquiry.proposedAmountNgn)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748B' }}>Whole-Share Estimate:</span>
                  <strong>{Number(selectedEnquiry.indicativeWholeShares || 0).toLocaleString('en-NG')} shares</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748B' }}>Indicative Ownership:</span>
                  <strong>{formatOwnershipPct(selectedEnquiry.indicativeOwnershipPct)}</strong>
                </div>
                {Number(selectedEnquiry.indicativeCashBalanceNgn) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748B' }}>Cash Balance:</span>
                    <strong style={{ color: '#8F6D22' }}>{formatNairaExact(selectedEnquiry.indicativeCashBalanceNgn)}</strong>
                  </div>
                )}
              </div>

              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', marginBottom: '5px' }}>
                  Investor Message
                </div>
                <div style={{ background: '#FFFFFF', borderRadius: '10px', padding: '12px', border: '1px solid #E6E0D4', fontSize: '13px', color: '#334155', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
                  {selectedEnquiry.message || 'No additional message provided.'}
                </div>
              </div>

              <div style={{ display: 'grid', gap: '8px', paddingTop: '8px', borderTop: '1px solid #E6E0D4' }}>
                <label style={{ fontSize: '12px', fontWeight: 800, color: '#064E3B' }}>
                  Review Status
                </label>
                <select
                  value={statusDraft}
                  onChange={(e) => setStatusDraft(e.target.value)}
                  style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: '13px', fontWeight: 700 }}
                >
                  {Object.entries(STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>

                <label style={{ fontSize: '12px', fontWeight: 800, color: '#064E3B', marginTop: '4px' }}>
                  Internal Executive Notes
                </label>
                <textarea
                  rows={3}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Record call outcomes, KYC/NDA status, or follow-up dates..."
                  style={{ padding: '9px 12px', borderRadius: '9px', border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: '13px', fontFamily: 'inherit' }}
                />

                <button
                  type="button"
                  disabled={savingUpdate}
                  onClick={handleSaveReview}
                  style={{
                    marginTop: '4px',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: '#064E3B',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 800,
                    border: 'none',
                    cursor: 'pointer',
                    opacity: savingUpdate ? 0.7 : 1,
                  }}
                >
                  {savingUpdate ? 'Saving Review...' : 'Save Review Update'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
