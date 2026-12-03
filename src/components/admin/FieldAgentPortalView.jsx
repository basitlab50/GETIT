import React, { useState, useMemo } from 'react';
import { Home, Store, Wallet, User, Copy, LogOut, Search, CheckCircle2, Clock, AlertCircle, ArrowLeft } from 'lucide-react';

function resolveShopTier(store, defaultRate = 5000) {
  const cat = String(store?.category || store?.storeType || '').toLowerCase();
  const explicitPrice = Number(store?.agentCommission || store?.commissionAmount || 0);
  if (store?.commissionTier && explicitPrice > 0) {
    return { tierLabel: store.commissionTier, price: explicitPrice };
  }
  if (cat.includes('pharmacy') || cat.includes('dispensary') || cat.includes('supermarket')) {
    return { tierLabel: 'Tier 1 • Premium Store', price: explicitPrice || defaultRate };
  }
  if (cat.includes('grocery') || cat.includes('fresh') || cat.includes('restaurant')) {
    return { tierLabel: 'Tier 2 • Standard Store', price: explicitPrice || defaultRate };
  }
  return { tierLabel: 'Standard Merchant Tier', price: explicitPrice || defaultRate };
}

export default function FieldAgentPortalView({
  agent,
  stores = [],
  shopAuditDecisions = {},
  commissionLedger = [],
  isInspectorMode = false,
  canReturnToManager = false,
  onReturnToManager,
  onExitToHQ,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState('HOME'); // 'HOME' | 'SHOPS' | 'EARNINGS' | 'PROFILE'
  const [shopSearch, setShopSearch] = useState('');
  const [shopFilter, setShopFilter] = useState('ALL');
  const [earningsFilter, setEarningsFilter] = useState('ALL'); // 'ALL' | 'PAID' | 'UNCASHED' | 'PENDING'
  const [copiedCode, setCopiedCode] = useState(false);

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

  const myLedgerEntries = useMemo(() => {
    const idUp = String(agentId).toUpperCase();
    return (Array.isArray(commissionLedger) ? commissionLedger : []).filter(
      (entry) =>
        String(entry.partnerCode || entry.agentStaffId || entry.staffId || '').toUpperCase() === idUp
    );
  }, [commissionLedger, agentId]);

  const enrichedShopEarnings = useMemo(() => {
    const paidStoreIds = new Set(
      myLedgerEntries
        .filter((e) => ['PAID', 'SETTLED', 'CASHED_OUT'].includes(String(e.status || '').toUpperCase()))
        .map((e) => String(e.storeId || e.store_id || ''))
        .filter(Boolean)
    );

    return myShops.map((st) => {
      const decision = shopAuditDecisions[st.id]?.status || 'PENDING';
      const { tierLabel, price } = resolveShopTier(st, commissionRate);
      const isFlagged = decision === 'FLAGGED_WRONG';
      const isVerified = decision === 'APPROVED';
      const isCashedOut = isVerified && (paidStoreIds.has(String(st.id)) || Boolean(st.commissionPaid));

      return {
        store: st,
        tierLabel,
        price: isFlagged ? 0 : price,
        decision,
        isVerified,
        isFlagged,
        isCashedOut,
        payoutStatus: isFlagged
          ? 'FLAGGED'
          : isCashedOut
          ? 'PAID'
          : isVerified
          ? 'UNCASHED'
          : 'PENDING',
      };
    });
  }, [myShops, shopAuditDecisions, myLedgerEntries, commissionRate]);

  const stats = useMemo(() => {
    const verifiedItems = enrichedShopEarnings.filter((x) => x.isVerified);
    const pendingItems = enrichedShopEarnings.filter((x) => !x.isVerified && !x.isFlagged);
    const flaggedCount = enrichedShopEarnings.filter((x) => x.isFlagged).length;

    const verifiedEarned = verifiedItems.reduce((s, x) => s + x.price, 0);
    const pendingEarned = pendingItems.reduce((s, x) => s + x.price, 0);
    const totalEarned = verifiedEarned + pendingEarned;

    const ledgerPaidSum = myLedgerEntries
      .filter((e) => ['PAID', 'SETTLED', 'CASHED_OUT'].includes(String(e.status || '').toUpperCase()))
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const cashedOut = Math.max(Number(agent?.commissionPaid) || 0, ledgerPaidSum);
    const uncashedBalance = Math.max(0, totalEarned - cashedOut);
    const targetPct = Math.min(100, Math.round((myShops.length / monthlyTarget) * 100));

    return {
      verified: verifiedItems.length,
      pending: pendingItems.length,
      flagged: flaggedCount,
      verifiedEarned,
      pendingEarned,
      totalEarned,
      cashedOut,
      uncashedBalance,
      targetPct,
    };
  }, [enrichedShopEarnings, myLedgerEntries, agent, myShops.length, monthlyTarget]);

  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    return enrichedShopEarnings.filter((item) => {
      if (shopFilter === 'VERIFIED' && !item.isVerified) return false;
      if (shopFilter === 'PENDING' && (item.isVerified || item.isFlagged)) return false;
      if (!q) return true;
      const st = item.store;
      return [st.name, st.category, st.address, st.district, st.location, st.phone, st.ownerName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [enrichedShopEarnings, shopSearch, shopFilter]);

  const filteredEarnings = useMemo(() => {
    return enrichedShopEarnings.filter((item) => {
      if (earningsFilter === 'ALL') return true;
      return item.payoutStatus === earningsFilter;
    });
  }, [enrichedShopEarnings, earningsFilter]);

  const handleCopyCode = () => {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(agentId);
      }
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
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

      {/* Main Responsive Content Container */}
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
        {/* TAB 1: HOME */}
        {activeTab === 'HOME' && (
          <>
            {/* Commission Wallet Card */}
            <div
              onClick={() => setActiveTab('EARNINGS')}
              style={{
                background: 'linear-gradient(135deg, #065F46 0%, #059669 100%)',
                borderRadius: '18px',
                padding: '20px',
                color: '#FFFFFF',
                boxShadow: '0 10px 24px rgba(5, 150, 105, 0.25)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#A7F3D0', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Total Earnings
                </span>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#D1FAE5' }}>Full Breakdown ➔</span>
              </div>
              <div style={{ fontSize: '30px', fontWeight: 900, marginTop: '4px', letterSpacing: '-0.5px' }}>
                ₦{stats.totalEarned.toLocaleString()}
              </div>
              <div style={{ fontSize: '12px', color: '#D1FAE5', marginTop: '2px' }}>
                {myShops.length} shops onboarded via your code ({agentId})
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
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#A7F3D0' }}>✅ CASHED OUT</div>
                  <div style={{ fontSize: '16px', fontWeight: 900, marginTop: '2px' }}>
                    ₦{stats.cashedOut.toLocaleString()}
                  </div>
                </div>

                <div style={{ background: 'rgba(255,255,255,0.14)', borderRadius: '12px', padding: '10px 12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#FDE68A' }}>💰 NOT YET CASHED OUT</div>
                  <div style={{ fontSize: '16px', fontWeight: 900, marginTop: '2px' }}>
                    ₦{stats.uncashedBalance.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Agent Referral Code Card (How to Onboard via Mobile App) */}
            <div style={{ ...cardStyle, background: '#F0FDFA', border: '1.5px solid #99F6E4' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#0F766E', textTransform: 'uppercase' }}>
                    My Agent Onboarding Code
                  </div>
                  <div style={{ fontSize: '22px', fontWeight: 900, fontFamily: 'monospace', color: '#042F2E', marginTop: '2px' }}>
                    {agentId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  style={{
                    padding: '10px 15px',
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
              <p style={{ fontSize: '12px', color: '#334155', margin: '8px 0 0', lineHeight: 1.5 }}>
                To onboard a shop, have the merchant register directly on the <strong>GETIT Mobile App</strong> using your Agent Code (<strong>{agentId}</strong>). Every onboarded shop and commission appears here automatically.
              </p>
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

              {enrichedShopEarnings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '22px 12px', color: '#64748B', fontSize: '12.5px', lineHeight: 1.5 }}>
                  No shops onboarded yet. Share your Agent Code <strong>{agentId}</strong> with merchants when they sign up on the GETIT Mobile App.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {enrichedShopEarnings.slice(0, 4).map(({ store: st, tierLabel, price, isVerified, isFlagged }) => (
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
                        <div style={{ fontSize: '10.5px', color: '#0F766E', fontWeight: 700, marginTop: '2px' }}>
                          {tierLabel}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 900, color: isFlagged ? '#B91C1C' : '#15803D' }}>
                          +₦{price.toLocaleString()}
                        </div>
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            display: 'inline-block',
                            marginTop: '3px',
                            background: isVerified ? '#DCFCE7' : isFlagged ? '#FEE2E2' : '#FEF3C7',
                            color: isVerified ? '#15803D' : isFlagged ? '#B91C1C' : '#92400E',
                          }}
                        >
                          {isVerified ? '✅ Verified' : isFlagged ? '❌ Flagged' : '⏳ Pending'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 2: MY ONBOARDED SHOPS */}
        {activeTab === 'SHOPS' && (
          <div style={cardStyle}>
            <div style={{ marginBottom: '12px' }}>
              <h2 style={{ fontSize: '16px', fontWeight: 900, margin: 0, color: '#0F172A' }}>
                🏪 My Onboarded Shops ({filteredShops.length})
              </h2>
              <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
                Shops registered on the GETIT Mobile App using your code ({agentId})
              </div>
            </div>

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
                No shops match this filter yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredShops.map(({ store: st, tierLabel, price, isVerified, isFlagged }) => (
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
                          {st.category || 'Verified Store'} • {tierLabel}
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
                        {isFlagged ? '₦0 (Withheld)' : `+₦${price.toLocaleString()}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FULL EARNINGS, CASHED OUT & PER-SHOP TIER BREAKDOWN */}
        {activeTab === 'EARNINGS' && (
          <>
            {/* 3-Card Earnings Overview */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
              <div style={{ ...cardStyle, borderLeft: '4px solid #0F766E' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
                  Total Earned
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#0F172A', marginTop: '4px' }}>
                  ₦{stats.totalEarned.toLocaleString()}
                </div>
                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                  {myShops.length} total shops
                </div>
              </div>

              <div style={{ ...cardStyle, borderLeft: '4px solid #10B981' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#15803D', textTransform: 'uppercase' }}>
                  Cashed Out
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#15803D', marginTop: '4px' }}>
                  ₦{stats.cashedOut.toLocaleString()}
                </div>
                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                  Paid to your account
                </div>
              </div>

              <div style={{ ...cardStyle, borderLeft: '4px solid #F59E0B' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#B45309', textTransform: 'uppercase' }}>
                  Not Yet Cashed Out
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#B45309', marginTop: '4px' }}>
                  ₦{stats.uncashedBalance.toLocaleString()}
                </div>
                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                  Ready: ₦{Math.max(0, stats.verifiedEarned - stats.cashedOut).toLocaleString()} • Pending: ₦{stats.pendingEarned.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Per-Shop Earnings & Tier Ledger */}
            <div style={cardStyle}>
              <div style={{ marginBottom: '12px' }}>
                <h2 style={{ fontSize: '16px', fontWeight: 900, margin: 0, color: '#0F172A' }}>
                  💰 Earnings Per Shop ({filteredEarnings.length})
                </h2>
                <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
                  Exact tier, commission price, and payout status for every shop you onboarded
                </div>
              </div>

              {/* Filter Pills */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '14px' }}>
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'PAID', label: 'Cashed Out' },
                  { id: 'UNCASHED', label: 'Verified (Uncashed)' },
                  { id: 'PENDING', label: 'Pending Audit' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEarningsFilter(f.id)}
                    style={{
                      padding: '7px 11px',
                      borderRadius: '8px',
                      border: earningsFilter === f.id ? 'none' : '1px solid #CBD5E1',
                      background: earningsFilter === f.id ? '#0F766E' : '#FFFFFF',
                      color: earningsFilter === f.id ? '#FFFFFF' : '#334155',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredEarnings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 14px', background: '#F8FAFC', borderRadius: '12px', border: '1.5px dashed #CBD5E1', color: '#64748B', fontSize: '12.5px' }}>
                  No shop earnings in this category yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {filteredEarnings.map(({ store: st, tierLabel, price, payoutStatus }) => {
                    const statusStyle =
                      payoutStatus === 'PAID'
                        ? { bg: '#DCFCE7', color: '#15803D', label: '✅ Cashed Out' }
                        : payoutStatus === 'UNCASHED'
                        ? { bg: '#CCFBF1', color: '#0F766E', label: '💚 Ready (Uncashed)' }
                        : payoutStatus === 'FLAGGED'
                        ? { bg: '#FEE2E2', color: '#B91C1C', label: '❌ Flagged (₦0)' }
                        : { bg: '#FEF3C7', color: '#92400E', label: '⏳ Pending Audit' };

                    return (
                      <div
                        key={st.id}
                        style={{
                          padding: '13px 14px',
                          borderRadius: '14px',
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '10px',
                        }}
                      >
                        <div style={{ flex: 1, minWidth: '180px' }}>
                          <div style={{ fontSize: '14px', fontWeight: 900, color: '#0F172A' }}>{st.name}</div>
                          <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>
                            📍 {st.address || st.district || st.location || 'Registered Location'}
                          </div>
                          <div style={{ display: 'inline-block', marginTop: '5px', fontSize: '10.5px', fontWeight: 800, padding: '2px 8px', borderRadius: '6px', background: '#EEF2FF', color: '#4338CA' }}>
                            {tierLabel}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '16px', fontWeight: 900, color: payoutStatus === 'FLAGGED' ? '#B91C1C' : '#15803D' }}>
                            ₦{price.toLocaleString()}
                          </div>
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: '999px',
                              background: statusStyle.bg,
                              color: statusStyle.color,
                              display: 'inline-block',
                              marginTop: '4px',
                            }}
                          >
                            {statusStyle.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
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

      {/* Sticky Bottom App Navigation Bar */}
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
            { id: 'EARNINGS', label: 'Earnings', icon: Wallet },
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
