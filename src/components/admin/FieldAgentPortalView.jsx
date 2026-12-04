import React, { useState, useMemo } from 'react';
import {
  Home,
  Store,
  Wallet,
  User,
  Copy,
  Check,
  LogOut,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Sparkles,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';

function resolveShopTier(store, defaultRate = 5000) {
  const cat = String(store?.category || store?.storeType || '').toLowerCase();
  const explicitPrice = Number(store?.agentCommission || store?.commissionAmount || 0);
  if (store?.commissionTier && explicitPrice > 0) {
    return { tierLabel: store.commissionTier, price: explicitPrice };
  }
  if (cat.includes('pharmacy') || cat.includes('dispensary') || cat.includes('supermarket')) {
    return { tierLabel: 'Tier 1 • Premium', price: explicitPrice || defaultRate };
  }
  if (cat.includes('grocery') || cat.includes('fresh') || cat.includes('restaurant')) {
    return { tierLabel: 'Tier 2 • Standard', price: explicitPrice || defaultRate };
  }
  return { tierLabel: 'Standard Tier', price: explicitPrice || defaultRate };
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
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
  const [earningsFilter, setEarningsFilter] = useState('ALL');
  const [copiedCode, setCopiedCode] = useState(false);

  const agentId = agent?.agentStaffId || agent?.staffId || 'AG-FIELD';
  const agentName = String(agent?.fullName || 'Field Agent')
    .replace(/\s*\(Field Agent\)\s*$/i, '')
    .trim();
  const firstName = agentName.split(' ')[0] || 'Agent';
  const initials = agentName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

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

  const surfaceCard = {
    background: '#FFFFFF',
    borderRadius: '22px',
    padding: '18px',
    border: '1px solid rgba(15, 23, 42, 0.06)',
    boxShadow: '0 6px 24px rgba(15, 23, 42, 0.04)',
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#F5F7F6',
        color: '#0F172A',
        fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: 'calc(96px + env(safe-area-inset-bottom, 0px))',
        overflowX: 'hidden',
        touchAction: 'manipulation',
      }}
    >
      {/* Inspector Strip (ONLY shown when CEO or Manager is previewing) */}
      {isInspectorMode && (
        <div
          style={{
            background: '#0F172A',
            color: '#F8FAFC',
            padding: '10px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '12px',
          }}
        >
          <span style={{ fontWeight: 600 }}>
            Previewing <strong>{agentName}</strong> ({agentId})
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            {canReturnToManager && onReturnToManager && (
              <button
                type="button"
                onClick={onReturnToManager}
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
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
                <span>Manager</span>
              </button>
            )}
            {onExitToHQ && (
              <button
                type="button"
                onClick={onExitToHQ}
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
                  background: '#10B981',
                  color: '#022C22',
                  border: 'none',
                  fontSize: '11.5px',
                  fontWeight: 900,
                  cursor: 'pointer',
                }}
              >
                Exit to HQ
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sleek Native App Top Header */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: 'rgba(245, 247, 246, 0.88)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderBottom: '1px solid rgba(15, 23, 42, 0.05)',
        }}
      >
        <div
          style={{
            maxWidth: '520px',
            margin: '0 auto',
            padding: '14px 18px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #022C22 0%, #0F766E 100%)',
                color: '#FDE68A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 900,
                fontSize: '15px',
                letterSpacing: '0.5px',
                boxShadow: '0 4px 12px rgba(4, 47, 46, 0.22)',
                flexShrink: 0,
              }}
            >
              {initials || 'AG'}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748B' }}>
                {getGreeting()}
              </div>
              <div
                style={{
                  fontSize: '17px',
                  fontWeight: 900,
                  color: '#022C22',
                  letterSpacing: '-0.3px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                }}
              >
                {firstName}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                padding: '5px 10px',
                borderRadius: '999px',
                background: '#ECFDF5',
                color: '#047857',
                border: '1px solid #A7F3D0',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10B981' }} />
              Active
            </span>
            <button
              type="button"
              onClick={isInspectorMode && onExitToHQ ? onExitToHQ : onLogout}
              title="Sign Out"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '12px',
                background: '#FFFFFF',
                border: '1px solid rgba(15, 23, 42, 0.08)',
                color: '#475569',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Mobile-App Column */}
      <main
        style={{
          flex: 1,
          width: '100%',
          maxWidth: '520px',
          margin: '0 auto',
          padding: '14px 16px 20px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        {/* ================= TAB 1: HOME ================= */}
        {activeTab === 'HOME' && (
          <>
            {/* Luxury Metallic Emerald Wallet Card */}
            <div
              onClick={() => setActiveTab('EARNINGS')}
              style={{
                background: 'linear-gradient(145deg, #022C22 0%, #064E3B 58%, #0F766E 100%)',
                borderRadius: '26px',
                padding: '22px 20px',
                color: '#FFFFFF',
                position: 'relative',
                overflow: 'hidden',
                boxShadow: '0 16px 36px rgba(2, 44, 34, 0.28)',
                cursor: 'pointer',
              }}
            >
              {/* Subtle Luxury Gold Accent Orb */}
              <div
                style={{
                  position: 'absolute',
                  top: '-45px',
                  right: '-35px',
                  width: '150px',
                  height: '150px',
                  borderRadius: '50%',
                  background: 'radial-gradient(circle, rgba(251, 191, 36, 0.22) 0%, rgba(251, 191, 36, 0) 70%)',
                  pointerEvents: 'none',
                }}
              />

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={13} color="#FCD34D" />
                  <span style={{ fontSize: '11px', fontWeight: 700, color: '#A7F3D0', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                    GETIT Agent Wallet
                  </span>
                </div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#E2E8F0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2px',
                  }}
                >
                  Details <ChevronRight size={14} />
                </span>
              </div>

              <div
                style={{
                  fontSize: '34px',
                  fontWeight: 900,
                  marginTop: '10px',
                  letterSpacing: '-1px',
                  fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                }}
              >
                ₦{stats.totalEarned.toLocaleString()}
              </div>
              <div style={{ fontSize: '12px', color: 'rgba(209, 250, 229, 0.85)', marginTop: '2px' }}>
                Total commission across {myShops.length} onboarded {myShops.length === 1 ? 'shop' : 'shops'}
              </div>

              {/* Frosted Glass Payout Split */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '10px',
                  marginTop: '18px',
                }}
              >
                <div
                  style={{
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    borderRadius: '16px',
                    padding: '12px',
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 700, color: '#A7F3D0', letterSpacing: '0.4px' }}>
                    CASHED OUT
                  </div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '4px', fontFamily: "'Outfit', sans-serif" }}>
                    ₦{stats.cashedOut.toLocaleString()}
                  </div>
                </div>

                <div
                  style={{
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    borderRadius: '16px',
                    padding: '12px',
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 700, color: '#FDE68A', letterSpacing: '0.4px' }}>
                    UNCASHED BALANCE
                  </div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '4px', fontFamily: "'Outfit', sans-serif" }}>
                    ₦{stats.uncashedBalance.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Agent Code Share Pill Card */}
            <div style={surfaceCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748B', letterSpacing: '0.6px', textTransform: 'uppercase' }}>
                    Your Onboarding Code
                  </div>
                  <div
                    style={{
                      fontSize: '21px',
                      fontWeight: 900,
                      color: '#022C22',
                      fontFamily: "'Outfit', monospace",
                      letterSpacing: '0.5px',
                      marginTop: '3px',
                    }}
                  >
                    {agentId}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  style={{
                    padding: '11px 16px',
                    borderRadius: '14px',
                    background: copiedCode ? '#059669' : '#022C22',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.2s ease',
                    flexShrink: 0,
                  }}
                >
                  {copiedCode ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '10px', lineHeight: 1.5 }}>
                Merchants enter this code on the <strong style={{ color: '#0F172A' }}>GETIT Mobile App</strong> when signing up. Every verified shop credits your wallet automatically.
              </div>
            </div>

            {/* 3 Clean Metric Pills */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              {[
                { label: 'Total Shops', value: myShops.length, accent: '#022C22', bg: '#FFFFFF' },
                { label: 'Verified', value: stats.verified, accent: '#059669', bg: '#ECFDF5' },
                { label: 'In Review', value: stats.pending, accent: '#D97706', bg: '#FFFBEB' },
              ].map((m) => (
                <div
                  key={m.label}
                  onClick={() => setActiveTab('SHOPS')}
                  style={{
                    background: m.bg,
                    borderRadius: '18px',
                    padding: '14px 10px',
                    textAlign: 'center',
                    border: '1px solid rgba(15, 23, 42, 0.06)',
                    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.03)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: '22px', fontWeight: 900, color: m.accent, fontFamily: "'Outfit', sans-serif" }}>
                    {m.value}
                  </div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', marginTop: '2px' }}>
                    {m.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Monthly Goal Bar */}
            <div style={surfaceCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>Monthly Target</span>
                <span style={{ fontSize: '12.5px', fontWeight: 900, color: '#0F766E' }}>
                  {myShops.length} of {monthlyTarget} ({stats.targetPct}%)
                </span>
              </div>
              <div style={{ width: '100%', height: '8px', borderRadius: '999px', background: '#E2E8F0', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${stats.targetPct}%`,
                    height: '100%',
                    borderRadius: '999px',
                    background: 'linear-gradient(90deg, #064E3B 0%, #10B981 100%)',
                    transition: 'width 0.35s ease',
                  }}
                />
              </div>
            </div>

            {/* Recent Shops Activity */}
            <div style={surfaceCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <span style={{ fontSize: '14px', fontWeight: 900, color: '#0F172A' }}>Recent Shops</span>
                {myShops.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('SHOPS')}
                    style={{ background: 'transparent', border: 'none', color: '#0F766E', fontSize: '12px', fontWeight: 800, cursor: 'pointer' }}
                  >
                    View all
                  </button>
                )}
              </div>

              {enrichedShopEarnings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 10px', color: '#64748B', fontSize: '12.5px', lineHeight: 1.55 }}>
                  No shops linked yet. Share <strong style={{ color: '#022C22' }}>{agentId}</strong> with merchants on the GETIT app to start earning.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {enrichedShopEarnings.slice(0, 4).map(({ store: st, tierLabel, price, isVerified, isFlagged }) => (
                    <div
                      key={st.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '12px',
                        borderRadius: '16px',
                        background: '#F8FAFC',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '13px',
                            background: '#ECFDF5',
                            color: '#047857',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <Store size={18} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {st.name}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {st.address || st.district || st.location || 'Registered Area'}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: '13.5px', fontWeight: 900, color: isFlagged ? '#DC2626' : '#059669' }}>
                          +₦{price.toLocaleString()}
                        </div>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: isVerified ? '#059669' : isFlagged ? '#DC2626' : '#D97706', marginTop: '2px' }}>
                          {isVerified ? 'Verified' : isFlagged ? 'Flagged' : tierLabel}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ================= TAB 2: MY SHOPS ================= */}
        {activeTab === 'SHOPS' && (
          <>
            <div style={surfaceCard}>
              <div style={{ fontSize: '18px', fontWeight: 900, color: '#022C22', fontFamily: "'Outfit', sans-serif" }}>
                My Onboarded Shops
              </div>
              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px', marginBottom: '14px' }}>
                {myShops.length} {myShops.length === 1 ? 'store' : 'stores'} registered via {agentId}
              </div>

              {/* Search Input (16px font prevents iOS zoom) */}
              <div style={{ position: 'relative', marginBottom: '12px' }}>
                <input
                  type="text"
                  value={shopSearch}
                  onChange={(e) => setShopSearch(e.target.value)}
                  placeholder="Search shop name or area..."
                  style={{
                    width: '100%',
                    padding: '11px 14px 11px 38px',
                    borderRadius: '14px',
                    border: '1px solid #E2E8F0',
                    background: '#F8FAFC',
                    fontSize: '16px',
                    color: '#0F172A',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
                <Search size={16} style={{ position: 'absolute', left: '13px', top: '14px', color: '#94A3B8' }} />
              </div>

              {/* Segmented Filter Control */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', background: '#F1F5F9', padding: '4px', borderRadius: '14px' }}>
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
                      padding: '8px 6px',
                      borderRadius: '10px',
                      border: 'none',
                      background: shopFilter === f.id ? '#FFFFFF' : 'transparent',
                      color: shopFilter === f.id ? '#022C22' : '#64748B',
                      boxShadow: shopFilter === f.id ? '0 2px 6px rgba(15,23,42,0.06)' : 'none',
                      fontSize: '12px',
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
              <div style={{ ...surfaceCard, textAlign: 'center', padding: '36px 18px', color: '#64748B', fontSize: '13px' }}>
                No shops found in this view.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredShops.map(({ store: st, tierLabel, price, isVerified, isFlagged }) => (
                  <div key={st.id} style={surfaceCard}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '15px', fontWeight: 900, color: '#0F172A' }}>{st.name}</div>
                        <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0F766E', marginTop: '2px' }}>
                          {st.category || 'Verified Store'} • {tierLabel}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 800,
                          padding: '5px 10px',
                          borderRadius: '999px',
                          background: isVerified ? '#ECFDF5' : isFlagged ? '#FEF2F2' : '#FFFBEB',
                          color: isVerified ? '#047857' : isFlagged ? '#DC2626' : '#B45309',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          flexShrink: 0,
                        }}
                      >
                        {isVerified ? <CheckCircle2 size={12} /> : isFlagged ? <AlertCircle size={12} /> : <Clock size={12} />}
                        <span>{isVerified ? 'Verified' : isFlagged ? 'Flagged' : 'In Review'}</span>
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '10px', fontSize: '12.5px', color: '#334155', fontWeight: 600 }}>
                      <MapPin size={14} color="#0F766E" style={{ flexShrink: 0 }} />
                      <span>{st.address || st.district || st.location || 'Registered Location'}</span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: '12px',
                        paddingTop: '10px',
                        borderTop: '1px solid #F1F5F9',
                      }}
                    >
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#64748B', fontWeight: 600 }}>
                        <Phone size={13} />
                        <span>{st.phone || '—'}</span>
                      </div>
                      <span style={{ fontSize: '15px', fontWeight: 900, color: isFlagged ? '#DC2626' : '#059669', fontFamily: "'Outfit', sans-serif" }}>
                        {isFlagged ? '₦0' : `+₦${price.toLocaleString()}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ================= TAB 3: EARNINGS ================= */}
        {activeTab === 'EARNINGS' && (
          <>
            {/* Dark Emerald Earnings Hero */}
            <div
              style={{
                background: 'linear-gradient(145deg, #022C22 0%, #065F46 100%)',
                borderRadius: '24px',
                padding: '20px',
                color: '#FFFFFF',
                boxShadow: '0 14px 32px rgba(2, 44, 34, 0.24)',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#A7F3D0', letterSpacing: '0.7px', textTransform: 'uppercase' }}>
                Lifetime Earnings
              </div>
              <div style={{ fontSize: '32px', fontWeight: 900, marginTop: '6px', fontFamily: "'Outfit', sans-serif" }}>
                ₦{stats.totalEarned.toLocaleString()}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '16px' }}>
                <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: 700, color: '#A7F3D0' }}>CASHED OUT</div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px', fontFamily: "'Outfit', sans-serif" }}>
                    ₦{stats.cashedOut.toLocaleString()}
                  </div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '14px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: 700, color: '#FDE68A' }}>NOT CASHED OUT</div>
                  <div style={{ fontSize: '17px', fontWeight: 900, marginTop: '3px', fontFamily: "'Outfit', sans-serif" }}>
                    ₦{stats.uncashedBalance.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Per-Shop Earnings Breakdown */}
            <div style={surfaceCard}>
              <div style={{ fontSize: '16px', fontWeight: 900, color: '#022C22', fontFamily: "'Outfit', sans-serif" }}>
                Earnings Per Shop
              </div>
              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px', marginBottom: '12px' }}>
                Tier, commission price, and payout status for each store
              </div>

              <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px', marginBottom: '14px' }}>
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'PAID', label: 'Cashed Out' },
                  { id: 'UNCASHED', label: 'Uncashed' },
                  { id: 'PENDING', label: 'In Review' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEarningsFilter(f.id)}
                    style={{
                      padding: '8px 13px',
                      borderRadius: '999px',
                      border: 'none',
                      background: earningsFilter === f.id ? '#022C22' : '#F1F5F9',
                      color: earningsFilter === f.id ? '#FFFFFF' : '#475569',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredEarnings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 12px', color: '#64748B', fontSize: '12.5px' }}>
                  No shop earnings in this filter yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {filteredEarnings.map(({ store: st, tierLabel, price, payoutStatus }) => {
                    const pill =
                      payoutStatus === 'PAID'
                        ? { bg: '#ECFDF5', color: '#047857', label: 'Cashed Out' }
                        : payoutStatus === 'UNCASHED'
                        ? { bg: '#F0FDFA', color: '#0F766E', label: 'Ready (Uncashed)' }
                        : payoutStatus === 'FLAGGED'
                        ? { bg: '#FEF2F2', color: '#DC2626', label: 'Flagged' }
                        : { bg: '#FFFBEB', color: '#B45309', label: 'In Review' };

                    return (
                      <div
                        key={st.id}
                        style={{
                          padding: '13px 14px',
                          borderRadius: '16px',
                          background: '#F8FAFC',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {st.name}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {st.address || st.district || st.location || 'Registered Location'}
                          </div>
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: '6px',
                              fontSize: '10px',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: '999px',
                              background: '#EEF2FF',
                              color: '#4338CA',
                            }}
                          >
                            {tierLabel}
                          </span>
                        </div>

                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontSize: '16px', fontWeight: 900, color: payoutStatus === 'FLAGGED' ? '#DC2626' : '#059669', fontFamily: "'Outfit', sans-serif" }}>
                            ₦{price.toLocaleString()}
                          </div>
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: '4px',
                              fontSize: '10px',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: '999px',
                              background: pill.bg,
                              color: pill.color,
                            }}
                          >
                            {pill.label}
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

        {/* ================= TAB 4: PROFILE ================= */}
        {activeTab === 'PROFILE' && (
          <div style={surfaceCard}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', paddingBottom: '18px', borderBottom: '1px solid #F1F5F9' }}>
              <div
                style={{
                  width: '68px',
                  height: '68px',
                  borderRadius: '22px',
                  background: 'linear-gradient(135deg, #022C22 0%, #0F766E 100%)',
                  color: '#FDE68A',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '24px',
                  fontWeight: 900,
                  boxShadow: '0 10px 24px rgba(2, 44, 34, 0.22)',
                }}
              >
                {initials || 'AG'}
              </div>
              <div style={{ fontSize: '19px', fontWeight: 900, color: '#022C22', marginTop: '12px', fontFamily: "'Outfit', sans-serif" }}>
                {agentName}
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 700, color: '#0F766E', marginTop: '3px' }}>
                <ShieldCheck size={14} />
                <span>Verified Field Agent • {agentId}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '16px', fontSize: '13px' }}>
              {[
                { label: 'Agent Code', value: agentId },
                { label: 'Email', value: agent?.email || '—' },
                { label: 'Phone', value: agent?.phone || '—' },
                { label: 'Territory', value: agent?.assignedDistricts || agent?.territoryName || '—' },
                { label: 'Regional Manager', value: agent?.managerName || 'Regional HQ' },
                { label: 'Commission Rate', value: `₦${commissionRate.toLocaleString()} / shop` },
              ].map((row) => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '14px',
                    background: '#F8FAFC',
                  }}
                >
                  <span style={{ color: '#64748B', fontWeight: 600 }}>{row.label}</span>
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
                  marginTop: '18px',
                  padding: '13px',
                  borderRadius: '14px',
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#DC2626',
                  fontSize: '13.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Sign Out
              </button>
            )}
          </div>
        )}
      </main>

      {/* Floating Glassmorphic Native-App Bottom Dock */}
      <div
        style={{
          position: 'fixed',
          bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          left: '14px',
          right: '14px',
          zIndex: 50,
          pointerEvents: 'none',
        }}
      >
        <nav
          style={{
            maxWidth: '460px',
            margin: '0 auto',
            background: 'rgba(255, 255, 255, 0.94)',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
            borderRadius: '26px',
            padding: '6px',
            border: '1px solid rgba(15, 23, 42, 0.08)',
            boxShadow: '0 14px 36px rgba(2, 44, 34, 0.14)',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '4px',
            pointerEvents: 'auto',
          }}
        >
          {[
            { id: 'HOME', label: 'Home', icon: Home },
            { id: 'SHOPS', label: 'Shops', icon: Store },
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
                  padding: '9px 4px',
                  borderRadius: '20px',
                  border: 'none',
                  background: active ? '#022C22' : 'transparent',
                  color: active ? '#FFFFFF' : '#64748B',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '3px',
                  fontSize: '10.5px',
                  fontWeight: active ? 800 : 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                <Icon size={18} strokeWidth={active ? 2.4 : 2} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
