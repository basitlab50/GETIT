import React, { useState, useMemo } from 'react';
import { Home, Store, PlusCircle, User, Copy, LogOut, Search, CheckCircle2, Clock, AlertCircle, ArrowLeft } from 'lucide-react';

export default function FieldAgentPortalView({
  agent,
  stores = [],
  shopAuditDecisions = {},
  isInspectorMode = false, // true only when CEO or Manager is previewing
  canReturnToManager = false,
  onReturnToManager,
  onExitToHQ,
  onLogout,
  onOnboardShop,
}) {
  const [activeTab, setActiveTab] = useState('HOME'); // 'HOME' | 'SHOPS' | 'ONBOARD' | 'PROFILE'
  const [shopSearch, setShopSearch] = useState('');
  const [shopFilter, setShopFilter] = useState('ALL');
  const [copiedCode, setCopiedCode] = useState(false);
  const [submitSuccessMsg, setSubmitSuccessMsg] = useState('');
  const [shopForm, setShopForm] = useState({
    storeName: '',
    category: 'Grocery & Supermarket',
    ownerName: '',
    ownerPhone: '',
    locationName: '',
  });

  const agentId = agent?.agentStaffId || agent?.staffId || 'AG-FIELD';
  const agentName = String(agent?.fullName || 'Field Agent').replace(/\s*\(Field Agent\)\s*$/i, '').trim();
  const commissionRate = Number(agent?.commissionPerStore) || 5000;
  const monthlyTarget = Number(agent?.monthlyTargetStores) || 25;

  const myShops = useMemo(() => {
    const idUp = String(agentId).toUpperCase();
    return (Array.isArray(stores) ? stores : []).filter((s) => {
      const aId = String(s.agentStaffId || s.referralCode || '').toUpperCase();
      return aId && aId === idUp;
    });
  }, [stores, agentId]);

  const stats = useMemo(() => {
    const verified = myShops.filter((s) => shopAuditDecisions[s.id]?.status === 'APPROVED').length;
    const flagged = myShops.filter((s) => shopAuditDecisions[s.id]?.status === 'FLAGGED_WRONG').length;
    const pending = myShops.length - verified - flagged;
    const verifiedEarned = verified * commissionRate;
    const pendingEarned = pending * commissionRate;
    const totalPotential = (verified + pending) * commissionRate;
    const targetPct = Math.min(100, Math.round((myShops.length / monthlyTarget) * 100));
    return { verified, flagged, pending, verifiedEarned, pendingEarned, totalPotential, targetPct };
  }, [myShops, shopAuditDecisions, commissionRate, monthlyTarget]);

  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    return myShops.filter((st) => {
      const decision = shopAuditDecisions[st.id]?.status || 'PENDING';
      if (shopFilter === 'VERIFIED' && decision !== 'APPROVED') return false;
      if (shopFilter === 'PENDING' && decision !== 'PENDING') return false;
      if (!q) return true;
      return [st.name, st.category, st.address, st.district, st.location, st.phone, st.ownerName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [myShops, shopAuditDecisions, shopSearch, shopFilter]);

  const handleCopyCode = () => {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(agentId);
      }
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  const handleOnboardSubmit = (e) => {
    e.preventDefault();
    if (!shopForm.storeName.trim() || !shopForm.locationName.trim()) {
      alert('Please enter the Shop Name and Location Name.');
      return;
    }
    if (onOnboardShop) {
      onOnboardShop({
        storeName: shopForm.storeName.trim(),
        category: shopForm.category,
        ownerName: shopForm.ownerName.trim() || 'Store Owner',
        ownerPhone: shopForm.ownerPhone.trim() || 'Not provided',
        address: shopForm.locationName.trim(),
        agentStaffId: agentId,
        agentName,
      });
    }
    setSubmitSuccessMsg(`✅ "${shopForm.storeName.trim()}" onboarded and linked to ${agentId}!`);
    setShopForm({
      storeName: '',
      category: 'Grocery & Supermarket',
      ownerName: '',
      ownerPhone: '',
      locationName: '',
    });
    setTimeout(() => {
      setSubmitSuccessMsg('');
      setActiveTab('SHOPS');
    }, 1600);
  };

  const cardStyle = {
    background: '#FFFFFF',
    borderRadius: '16px',
    padding: '16px',
    border: '1px solid #E2E8F0',
    boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#F1F5F9',
        fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: '78px',
      }}
    >
      {/* Inspector Return Strip (ONLY shown when CEO or Manager is previewing) */}
      {isInspectorMode && (
        <div
          style={{
            background: '#1E293B',
            color: '#FFFFFF',
            padding: '10px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '12px',
          }}
        >
          <span style={{ fontWeight: 700 }}>
            👁️ Previewing Field Agent Portal: <strong>{agentName}</strong> ({agentId})
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            {canReturnToManager && onReturnToManager && (
              <button
                type="button"
                onClick={onReturnToManager}
                style={{
                  padding: '6px 11px',
                  borderRadius: '7px',
                  background: '#0F766E',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <ArrowLeft size={13} />
                <span>Back to Manager</span>
              </button>
            )}
            {onExitToHQ && (
              <button
                type="button"
                onClick={onExitToHQ}
                style={{
                  padding: '6px 11px',
                  borderRadius: '7px',
                  background: '#10B981',
                  color: '#042F2E',
                  border: 'none',
                  fontSize: '11.5px',
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                🏛️ Exit to HQ
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top Mobile-First Header */}
      <header
        style={{
          background: 'linear-gradient(135deg, #042F2E 0%, #0F766E 100%)',
          color: '#FFFFFF',
          padding: '16px 18px',
          boxShadow: '0 4px 16px rgba(4, 47, 46, 0.2)',
        }}
      >
        <div
          style={{
            maxWidth: '760px',
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#99F6E4', letterSpacing: '0.6px' }}>
              GETIT FIELD AGENT PORTAL
            </div>
            <h1
              style={{
                fontSize: '18px',
                fontWeight: 900,
                margin: '2px 0 0',
                color: '#FFFFFF',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Hi, {agentName.split(' ')[0]} 👋
            </h1>
            <div style={{ fontSize: '11.5px', color: '#CCFBF1', marginTop: '2px' }}>
              Code: <strong>{agentId}</strong> • {agent?.territoryName || agent?.assignedDistricts || 'Field Territory'}
            </div>
          </div>

          <button
            type="button"
            onClick={isInspectorMode && onExitToHQ ? onExitToHQ : onLogout}
            style={{
              padding: '8px 12px',
              borderRadius: '10px',
              background: 'rgba(255,255,255,0.14)',
              border: '1px solid rgba(255,255,255,0.25)',
              color: '#FFFFFF',
              fontSize: '11.5px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
            }}
          >
            <LogOut size={14} />
            <span>{isInspectorMode ? 'Exit' : 'Log Out'}</span>
          </button>
        </div>
      </header>

      {/* Main Responsive Content Container (Phone-First, Clean Centered on Laptop) */}
      <main
        style={{
          flex: 1,
          width: '100%',
          maxWidth: '760px',
          margin: '0 auto',
          padding: '16px 14px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {/* TAB 1: HOME & COMMISSIONS */}
        {activeTab === 'HOME' && (
          <>
            {/* Commission Wallet Card */}
            <div
              style={{
                background: 'linear-gradient(135deg, #065F46 0%, #059669 100%)',
                borderRadius: '18px',
                padding: '20px',
                color: '#FFFFFF',
                boxShadow: '0 10px 24px rgba(5, 150, 105, 0.25)',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#A7F3D0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                My Total Commission Balance
              </div>
              <div style={{ fontSize: '30px', fontWeight: 900, marginTop: '4px', letterSpacing: '-0.5px' }}>
                ₦{stats.totalPotential.toLocaleString()}
              </div>
              <div style={{ fontSize: '12px', color: '#D1FAE5', marginTop: '2px' }}>
                ₦{commissionRate.toLocaleString()} earned per verified shop onboarded
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  marginTop: '14px',
                }}
              >
                <div style={{ background: 'rgba(255,255,255,0.14)', borderRadius: '12px', padding: '10px 12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#A7F3D0' }}>✅ VERIFIED & READY</div>
                  <div style={{ fontSize: '16px', fontWeight: 900, marginTop: '2px' }}>
                    ₦{stats.verifiedEarned.toLocaleString()}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#D1FAE5' }}>{stats.verified} verified shops</div>
                </div>

                <div style={{ background: 'rgba(255,255,255,0.14)', borderRadius: '12px', padding: '10px 12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#FDE68A' }}>⏳ PENDING AUDIT</div>
                  <div style={{ fontSize: '16px', fontWeight: 900, marginTop: '2px' }}>
                    ₦{stats.pendingEarned.toLocaleString()}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#D1FAE5' }}>{stats.pending} shops in review</div>
                </div>
              </div>
            </div>

            {/* Monthly Target Progress */}
            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 800, color: '#0F172A' }}>
                  🎯 Monthly Onboarding Target
                </span>
                <span style={{ fontSize: '12.5px', fontWeight: 900, color: '#0F766E' }}>
                  {myShops.length} / {monthlyTarget} Shops ({stats.targetPct}%)
                </span>
              </div>
              <div style={{ width: '100%', height: '10px', borderRadius: '999px', background: '#E2E8F0', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${stats.targetPct}%`,
                    height: '100%',
                    borderRadius: '999px',
                    background: 'linear-gradient(90deg, #0F766E 0%, #10B981 100%)',
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
            </div>

            {/* Agent Referral Code Card */}
            <div style={{ ...cardStyle, background: '#F0FDFA', border: '1.5px solid #99F6E4' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#0F766E', textTransform: 'uppercase' }}>
                    My Agent Referral Code
                  </div>
                  <div style={{ fontSize: '20px', fontWeight: 900, fontFamily: 'monospace', color: '#042F2E', marginTop: '2px' }}>
                    {agentId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  style={{
                    padding: '9px 14px',
                    borderRadius: '10px',
                    background: '#0F766E',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Copy size={14} />
                  <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                </button>
              </div>
              <p style={{ fontSize: '11.5px', color: '#334155', margin: '8px 0 0', lineHeight: 1.45 }}>
                Share this code with shop owners when they sign up on GETIT — every verified shop is automatically credited to your commissions.
              </p>
            </div>

            {/* Quick Action Button */}
            <button
              type="button"
              onClick={() => setActiveTab('ONBOARD')}
              style={{
                width: '100%',
                padding: '15px 18px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 100%)',
                color: '#FFFFFF',
                border: 'none',
                fontSize: '14.5px',
                fontWeight: 900,
                cursor: 'pointer',
                boxShadow: '0 6px 18px rgba(15, 118, 110, 0.28)',
              }}
            >
              ➕ Onboard a New Shop Now
            </button>

            {/* Recent Shops Preview */}
            <div style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 900, color: '#0F172A', margin: 0 }}>
                  🏪 Recently Onboarded Shops ({myShops.length})
                </h3>
                {myShops.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('SHOPS')}
                    style={{ background: 'transparent', border: 'none', color: '#0F766E', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
                  >
                    See All ➔
                  </button>
                )}
              </div>

              {myShops.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 12px', color: '#64748B', fontSize: '12.5px' }}>
                  You haven&apos;t onboarded any shops yet. Tap <strong>Onboard a New Shop Now</strong> above to register your first merchant!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {myShops.slice(0, 4).map((st) => {
                    const status = shopAuditDecisions[st.id]?.status || 'PENDING';
                    return (
                      <div
                        key={st.id}
                        style={{
                          padding: '11px 12px',
                          borderRadius: '12px',
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A' }}>{st.name}</div>
                          <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>
                            📍 {st.address || st.district || st.location || 'Registered Location'}
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 800,
                            padding: '4px 8px',
                            borderRadius: '999px',
                            flexShrink: 0,
                            background: status === 'APPROVED' ? '#DCFCE7' : status === 'FLAGGED_WRONG' ? '#FEE2E2' : '#FEF3C7',
                            color: status === 'APPROVED' ? '#15803D' : status === 'FLAGGED_WRONG' ? '#B91C1C' : '#92400E',
                          }}
                        >
                          {status === 'APPROVED' ? '✅ Verified' : status === 'FLAGGED_WRONG' ? '❌ Flagged' : '⏳ Pending'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: MY ONBOARDED SHOPS */}
        {activeTab === 'SHOPS' && (
          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h2 style={{ fontSize: '16px', fontWeight: 900, margin: 0, color: '#0F172A' }}>
                  🏪 My Onboarded Shops ({filteredShops.length})
                </h2>
                <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
                  Every store you have registered with location &amp; commission status
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('ONBOARD')}
                style={{
                  padding: '8px 12px',
                  borderRadius: '9px',
                  background: '#0F766E',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                + Add Shop
              </button>
            </div>

            {/* Search & Filter */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  value={shopSearch}
                  onChange={(e) => setShopSearch(e.target.value)}
                  placeholder="Search shop name or location..."
                  style={{
                    width: '100%',
                    padding: '9px 12px 9px 34px',
                    borderRadius: '10px',
                    border: '1.5px solid #CBD5E1',
                    fontSize: '12.5px',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
                <Search size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#64748B' }} />
              </div>

              <div style={{ display: 'flex', gap: '6px' }}>
                {[
                  { id: 'ALL', label: `All (${myShops.length})` },
                  { id: 'VERIFIED', label: `Verified (${stats.verified})` },
                  { id: 'PENDING', label: `Pending (${stats.pending})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setShopFilter(f.id)}
                    style={{
                      flex: 1,
                      padding: '7px 8px',
                      borderRadius: '8px',
                      border: shopFilter === f.id ? 'none' : '1px solid #CBD5E1',
                      background: shopFilter === f.id ? '#0F172A' : '#FFFFFF',
                      color: shopFilter === f.id ? '#FFFFFF' : '#334155',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredShops.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 14px', background: '#F8FAFC', borderRadius: '12px', border: '1.5px dashed #CBD5E1', color: '#64748B', fontSize: '13px' }}>
                No shops match this view yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredShops.map((st) => {
                  const status = shopAuditDecisions[st.id]?.status || 'PENDING';
                  const isVerified = status === 'APPROVED';
                  const isFlagged = status === 'FLAGGED_WRONG';
                  return (
                    <div
                      key={st.id}
                      style={{
                        padding: '14px',
                        borderRadius: '14px',
                        background: '#F8FAFC',
                        border: `1.5px solid ${isVerified ? '#86EFAC' : isFlagged ? '#FCA5A5' : '#E2E8F0'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <div style={{ fontSize: '14.5px', fontWeight: 900, color: '#0F172A' }}>{st.name}</div>
                          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0F766E' }}>
                            {st.category || 'Verified Store'}
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 800,
                            padding: '4px 9px',
                            borderRadius: '999px',
                            background: isVerified ? '#DCFCE7' : isFlagged ? '#FEE2E2' : '#FEF3C7',
                            color: isVerified ? '#15803D' : isFlagged ? '#B91C1C' : '#92400E',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            flexShrink: 0,
                          }}
                        >
                          {isVerified ? <CheckCircle2 size={12} /> : isFlagged ? <AlertCircle size={12} /> : <Clock size={12} />}
                          <span>{isVerified ? 'Verified' : isFlagged ? 'Flagged' : 'Pending Audit'}</span>
                        </span>
                      </div>

                      <div style={{ fontSize: '12.5px', color: '#334155', fontWeight: 600 }}>
                        📍 Location: {st.address || st.district || st.location || 'Location not specified'}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', paddingTop: '6px', borderTop: '1px solid #E2E8F0', fontSize: '11.5px' }}>
                        <span style={{ color: '#475569' }}>
                          📞 {st.phone || '—'} {st.ownerName ? `• ${st.ownerName}` : ''}
                        </span>
                        <span style={{ fontWeight: 900, color: isFlagged ? '#B91C1C' : '#15803D' }}>
                          {isFlagged ? '₦0 (Withheld)' : `+₦${commissionRate.toLocaleString()}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ONBOARD A NEW SHOP (FAST MOBILE FORM — PLAIN LOCATION NAME, NO GPS/MAP) */}
        {activeTab === 'ONBOARD' && (
          <div style={cardStyle}>
            <h2 style={{ fontSize: '17px', fontWeight: 900, margin: 0, color: '#0F172A' }}>
              ➕ Onboard New Shop
            </h2>
            <p style={{ fontSize: '12px', color: '#64748B', margin: '4px 0 14px', lineHeight: 1.45 }}>
              Register a merchant store directly under your code (<strong>{agentId}</strong>). Enter the shop name and plain location name — no map or GPS pin needed.
            </p>

            {submitSuccessMsg && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: '#DCFCE7',
                  border: '1px solid #86EFAC',
                  color: '#15803D',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  marginBottom: '12px',
                }}
              >
                {submitSuccessMsg}
              </div>
            )}

            <form onSubmit={handleOnboardSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#1E293B', marginBottom: '4px' }}>
                  Shop / Business Name *
                </label>
                <input
                  type="text"
                  required
                  value={shopForm.storeName}
                  onChange={(e) => setShopForm({ ...shopForm, storeName: e.target.value })}
                  placeholder="e.g. Mega Fresh Supermarket"
                  style={{ width: '100%', padding: '11px 12px', borderRadius: '10px', border: '1.5px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#1E293B', marginBottom: '4px' }}>
                  Shop Category *
                </label>
                <select
                  value={shopForm.category}
                  onChange={(e) => setShopForm({ ...shopForm, category: e.target.value })}
                  style={{ width: '100%', padding: '11px 12px', borderRadius: '10px', border: '1.5px solid #CBD5E1', fontSize: '13px', background: '#FFFFFF', boxSizing: 'border-box', outline: 'none' }}
                >
                  <option value="Grocery & Supermarket">Grocery &amp; Supermarket</option>
                  <option value="Pharmacy & Health">Pharmacy &amp; Health</option>
                  <option value="Fresh Market & Produce">Fresh Market &amp; Produce</option>
                  <option value="Provision & Mini-Mart">Provision &amp; Mini-Mart</option>
                  <option value="Restaurant & Food">Restaurant &amp; Food</option>
                  <option value="Beauty & Essentials">Beauty &amp; Essentials</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#1E293B', marginBottom: '4px' }}>
                  Shop Location / Street &amp; Area Name *
                </label>
                <input
                  type="text"
                  required
                  value={shopForm.locationName}
                  onChange={(e) => setShopForm({ ...shopForm, locationName: e.target.value })}
                  placeholder="e.g. Aminu Kano Crescent, Wuse 2, Abuja"
                  style={{ width: '100%', padding: '11px 12px', borderRadius: '10px', border: '1.5px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#1E293B', marginBottom: '4px' }}>
                    Merchant Owner Name
                  </label>
                  <input
                    type="text"
                    value={shopForm.ownerName}
                    onChange={(e) => setShopForm({ ...shopForm, ownerName: e.target.value })}
                    placeholder="e.g. Alhaji Musa"
                    style={{ width: '100%', padding: '11px 12px', borderRadius: '10px', border: '1.5px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#1E293B', marginBottom: '4px' }}>
                    Merchant Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={shopForm.ownerPhone}
                    onChange={(e) => setShopForm({ ...shopForm, ownerPhone: e.target.value })}
                    placeholder="e.g. 0803 123 4567"
                    style={{ width: '100%', padding: '11px 12px', borderRadius: '10px', border: '1.5px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }}
                  />
                </div>
              </div>

              <button
                type="submit"
                style={{
                  width: '100%',
                  padding: '13px',
                  borderRadius: '12px',
                  background: '#0F766E',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '14px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  marginTop: '4px',
                }}
              >
                ✅ Submit Shop &amp; Credit My Commission
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: MY PROFILE */}
        {activeTab === 'PROFILE' && (
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div
                style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '14px',
                  background: '#0F766E',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '20px',
                  fontWeight: 900,
                }}
              >
                {agentName.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 style={{ fontSize: '17px', fontWeight: 900, margin: 0, color: '#0F172A' }}>{agentName}</h2>
                <div style={{ fontSize: '12px', color: '#0F766E', fontWeight: 800 }}>
                  GETIT Field Acquisition Agent • {agentId}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
              {[
                { label: 'Agent Referral Code', value: agentId },
                { label: 'Email Address', value: agent?.email || '—' },
                { label: 'Phone Number', value: agent?.phone || '—' },
                { label: 'Assigned Area / Districts', value: agent?.assignedDistricts || agent?.territoryName || '—' },
                { label: 'Reporting Regional Manager', value: agent?.managerName || 'Regional HQ' },
                { label: 'Commission Rate', value: `₦${commissionRate.toLocaleString()} per verified shop` },
              ].map((row) => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                  }}
                >
                  <span style={{ color: '#64748B', fontWeight: 700 }}>{row.label}</span>
                  <span style={{ color: '#0F172A', fontWeight: 800, textAlign: 'right' }}>{row.value}</span>
                </div>
              ))}
            </div>

            {!isInspectorMode && (
              <button
                type="button"
                onClick={onLogout}
                style={{
                  width: '100%',
                  marginTop: '16px',
                  padding: '12px',
                  borderRadius: '12px',
                  background: '#FEF2F2',
                  border: '1.5px solid #FCA5A5',
                  color: '#B91C1C',
                  fontSize: '13px',
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                🚪 Sign Out of Field Agent Portal
              </button>
            )}
          </div>
        )}
      </main>

      {/* Sticky Bottom App Navigation Bar (Super Easy Thumb Navigation on Phone + Clean on Laptop) */}
      <nav
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: '#FFFFFF',
          borderTop: '1.5px solid #E2E8F0',
          boxShadow: '0 -4px 18px rgba(15, 23, 42, 0.06)',
          zIndex: 50,
        }}
      >
        <div
          style={{
            maxWidth: '760px',
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
          }}
        >
          {[
            { id: 'HOME', label: 'Home', icon: Home },
            { id: 'SHOPS', label: `My Shops (${myShops.length})`, icon: Store },
            { id: 'ONBOARD', label: 'Onboard', icon: PlusCircle },
            { id: 'PROFILE', label: 'Profile', icon: User },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '10px 4px',
                  background: 'transparent',
                  border: 'none',
                  borderTop: active ? '3px solid #0F766E' : '3px solid transparent',
                  color: active ? '#0F766E' : '#64748B',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '3px',
                  fontSize: '11px',
                  fontWeight: active ? 900 : 700,
                  cursor: 'pointer',
                }}
              >
                <Icon size={19} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
