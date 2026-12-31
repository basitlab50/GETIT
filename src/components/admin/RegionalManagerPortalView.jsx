import React, { useState, useMemo } from 'react';
import {
  Home,
  Users,
  Store,
  Package,
  User,
  Copy,
  Check,
  X,
  LogOut,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  Phone,
  MapPin,
  ShieldCheck,
  Smartphone,
  FileText,
  Activity,
  Wallet,
  Lock,
  Unlock,
  Trash2,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/**
 * Smartphone-First Regional Manager Portal (matches FieldAgentPortalView.jsx native phone UX)
 * Strictly scoped to the manager's own supervised field agents, agent-onboarded shops,
 * territory commission float, and live orders at those shops.
 */
export default function RegionalManagerPortalView({
  manager,
  agents = [],
  stores = [],
  orders = [],
  shopAuditDecisions = {},
  isCeoSurveillance = false,
  onRecruitAgent,
  onInviteAgent,
  onOpenAgentDossier,
  onOpenAgentLogs,
  onEnterAgentMobile,
  onToggleAgentStatus,
  onRemoveAgent,
  onApproveShop,
  onFlagShop,
  onViewManagerAuditTrail,
  onExitToHQ,
  onAppointManager,
  onLogout,
}) {
  const [activeTab, setActiveTab] = useState('HOME'); // 'HOME' | 'AGENTS' | 'SHOPS' | 'ORDERS' | 'PROFILE'
  const [agentSearch, setAgentSearch] = useState('');
  const [agentStatusFilter, setAgentStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'RESTRICTED'
  const [shopSearch, setShopSearch] = useState('');
  const [shopFilter, setShopFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'APPROVED' | 'FLAGGED'
  const [ordersSubTab, setOrdersSubTab] = useState('ORDERS'); // 'ORDERS' | 'FLOAT'
  const [copiedId, setCopiedId] = useState(false);

  const surfaceCard = {
    background: '#FFFFFF',
    borderRadius: '22px',
    padding: '18px',
    border: '1px solid rgba(15, 23, 42, 0.06)',
    boxShadow: '0 6px 24px rgba(15, 23, 42, 0.04)',
  };

  // Empty state if HQ enters Manager preview before appointing any Regional Manager
  if (!manager) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          background: '#F5F7F6',
          color: '#0F172A',
          fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
        }}
      >
        <div style={{ ...surfaceCard, maxWidth: '420px', width: '100%', textAlign: 'center', padding: '36px 24px' }}>
          <div style={{ fontSize: '42px', marginBottom: '12px' }}>🗺️</div>
          <h2 style={{ fontSize: '20px', fontWeight: 900, margin: 0, color: '#022C22' }}>
            No Regional Managers Appointed Yet
          </h2>
          <p style={{ fontSize: '13px', color: '#64748B', margin: '10px 0 22px', lineHeight: 1.55 }}>
            Appoint your first Territory Hub Manager to supervise field agents, audit onboarded shops on mobile, and govern commission floats.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {onAppointManager && (
              <button
                type="button"
                onClick={onAppointManager}
                style={{
                  width: '100%',
                  padding: '13px',
                  borderRadius: '14px',
                  background: '#064E3B',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '13.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                + Appoint Regional Manager
              </button>
            )}
            {onExitToHQ && (
              <button
                type="button"
                onClick={onExitToHQ}
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '14px',
                  background: '#F1F5F9',
                  color: '#0F172A',
                  border: 'none',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ← Return to Executive HQ
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const mgrStaffId = manager.staffId || 'MG-HUB';
  const mgrName = String(manager.fullName || 'Regional Manager').trim();
  const firstName = mgrName.split(' ')[0] || 'Manager';
  const initials = mgrName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  // 1. Supervised field agents under this manager
  const territoryAgents = useMemo(() => {
    return (Array.isArray(agents) ? agents : []).filter(
      (a) => a.managerId === manager.staffId || (manager.territoryId && a.territoryId === manager.territoryId)
    );
  }, [agents, manager.staffId, manager.territoryId]);

  const territoryAgentIdSet = useMemo(() => {
    return new Set(
      territoryAgents
        .map((a) => String(a.agentStaffId || '').toUpperCase())
        .filter(Boolean)
    );
  }, [territoryAgents]);

  // 2. Strictly scoped territory shops (only stores onboarded by this manager's field agents)
  const territoryStores = useMemo(() => {
    return (Array.isArray(stores) ? stores : []).filter((s) => {
      const aId = String(s.agentStaffId || '').toUpperCase();
      if (!aId || aId === 'HQ-DIRECT' || aId.startsWith('HQ-')) return false;
      return territoryAgentIdSet.has(aId);
    });
  }, [stores, territoryAgentIdSet]);

  // 3. Strictly scoped territory orders (only orders placed at this manager's onboarded shops)
  const territoryOrders = useMemo(() => {
    return (Array.isArray(orders) ? orders : []).filter((ord) => {
      const storeName = String(ord.storeName || ord.vendorName || '').toLowerCase();
      return territoryStores.some(
        (s) => (s.name && s.name.toLowerCase() === storeName) || (s.id && s.id === ord.storeId)
      );
    });
  }, [orders, territoryStores]);

  // Categorized audit stats
  const rightStores = useMemo(
    () => territoryStores.filter((s) => shopAuditDecisions[s.id]?.status === 'APPROVED'),
    [territoryStores, shopAuditDecisions]
  );
  const wrongStores = useMemo(
    () => territoryStores.filter((s) => shopAuditDecisions[s.id]?.status === 'FLAGGED_WRONG'),
    [territoryStores, shopAuditDecisions]
  );
  const pendingStores = useMemo(
    () => territoryStores.filter((s) => !shopAuditDecisions[s.id]),
    [territoryStores, shopAuditDecisions]
  );

  const approvedFloat = rightStores.length * 5000;
  const pendingFloat = pendingStores.length * 5000;
  const withheldFloat = wrongStores.length * 5000;

  const activeAgentsCount = useMemo(
    () =>
      territoryAgents.filter(
        (a) => !['RESTRICTED', 'DEACTIVATED', 'SUSPENDED', 'INACTIVE'].includes(String(a.status || 'ACTIVE').toUpperCase())
      ).length,
    [territoryAgents]
  );

  // Filtered agents list
  const filteredAgents = useMemo(() => {
    const q = agentSearch.trim().toLowerCase();
    return territoryAgents.filter((a) => {
      const isDeactivated = ['RESTRICTED', 'DEACTIVATED', 'SUSPENDED', 'INACTIVE'].includes(
        String(a.status || 'ACTIVE').toUpperCase()
      );
      if (agentStatusFilter === 'ACTIVE' && isDeactivated) return false;
      if (agentStatusFilter === 'RESTRICTED' && !isDeactivated) return false;
      if (!q) return true;
      return [a.fullName, a.agentStaffId, a.phone, a.email, a.assignedDistricts]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [territoryAgents, agentSearch, agentStatusFilter]);

  // Filtered shops list
  const filteredStores = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    const base =
      shopFilter === 'APPROVED'
        ? rightStores
        : shopFilter === 'FLAGGED'
        ? wrongStores
        : shopFilter === 'PENDING'
        ? pendingStores
        : territoryStores;

    if (!q) return base;
    return base.filter((st) =>
      [st.name, st.category, st.district, st.address, st.agentStaffId, st.phone]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [shopFilter, rightStores, wrongStores, pendingStores, territoryStores, shopSearch]);

  const handleCopyStaffId = () => {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(mgrStaffId);
      }
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {}
  };

  const openGoogleMapsPin = (lat, lng, label) => {
    const la = Number(lat) || 9.0765;
    const ln = Number(lng) || 7.3986;
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${la},${ln}`)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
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
        paddingBottom: 'calc(98px + env(safe-area-inset-bottom, 0px))',
        overflowX: 'hidden',
        touchAction: 'manipulation',
      }}
    >
      {/* CEO Surveillance Strip (ONLY shown when Executive HQ is inspecting this manager) */}
      {isCeoSurveillance && (
        <div
          style={{
            background: 'linear-gradient(135deg, #78350F 0%, #B45309 100%)',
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
            👑 Inspecting <strong>{mgrName}</strong> ({mgrStaffId})
          </span>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {onViewManagerAuditTrail && (
              <button
                type="button"
                onClick={() => onViewManagerAuditTrail(manager)}
                style={{
                  padding: '5px 11px',
                  borderRadius: '999px',
                  background: '#FEF3C7',
                  color: '#78350F',
                  border: 'none',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                📜 Trail
              </button>
            )}
            {onExitToHQ && (
              <button
                type="button"
                onClick={onExitToHQ}
                style={{
                  padding: '5px 11px',
                  borderRadius: '999px',
                  background: '#FFFFFF',
                  color: '#78350F',
                  border: 'none',
                  fontSize: '11px',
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

      {/* Sleek Translucent Native-App Top Header */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: 'rgba(245, 247, 246, 0.9)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderBottom: '1px solid rgba(15, 23, 42, 0.06)',
        }}
      >
        <div
          style={{
            maxWidth: '540px',
            margin: '0 auto',
            padding: '13px 18px',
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
                boxShadow: '0 4px 12px rgba(4, 47, 46, 0.22)',
                flexShrink: 0,
              }}
            >
              {initials || 'MG'}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B' }}>
                {getGreeting()} • Regional Manager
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
              {mgrStaffId}
            </span>
            {!isCeoSurveillance && onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Sign Out"
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '12px',
                  background: '#FFFFFF',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  color: '#DC2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Mobile-First Scrollable Workspace */}
      <main
        style={{
          maxWidth: '540px',
          width: '100%',
          margin: '0 auto',
          padding: '16px 16px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          flex: 1,
        }}
      >
        {/* =============================================================== */}
        {/* TAB 1: HOME — TERRITORY COMMAND OVERVIEW                        */}
        {/* =============================================================== */}
        {activeTab === 'HOME' && (
          <>
            {/* Dark Emerald Territory Hero Card */}
            <div
              style={{
                background: 'linear-gradient(140deg, #022C22 0%, #064E3B 54%, #0F766E 100%)',
                borderRadius: '26px',
                padding: '22px',
                color: '#FFFFFF',
                boxShadow: '0 14px 34px rgba(4, 47, 46, 0.24)',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                <div>
                  <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.1em', color: '#99F6E4', textTransform: 'uppercase' }}>
                    {manager.territoryName || 'Territory Hub'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.78)', marginTop: '2px' }}>
                    {manager.assignedDistricts || 'Assigned Territory Districts'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyStaffId}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '999px',
                    background: 'rgba(255,255,255,0.14)',
                    border: '1px solid rgba(255,255,255,0.22)',
                    color: '#FDE68A',
                    fontSize: '11px',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer',
                  }}
                >
                  {copiedId ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedId ? 'Copied' : mgrStaffId}</span>
                </button>
              </div>

              <div style={{ marginTop: '18px' }}>
                <div style={{ fontSize: '11.5px', fontWeight: 700, color: 'rgba(255,255,255,0.78)' }}>
                  Approved Territory Commission Float
                </div>
                <div
                  style={{
                    fontFamily: "'Outfit', sans-serif",
                    fontSize: '34px',
                    fontWeight: 900,
                    letterSpacing: '-0.8px',
                    marginTop: '2px',
                    lineHeight: 1.1,
                  }}
                >
                  ₦{approvedFloat.toLocaleString()}
                </div>
                <div style={{ fontSize: '11.5px', color: '#A7F3D0', marginTop: '4px', fontWeight: 600 }}>
                  {rightStores.length} compliant shop{rightStores.length === 1 ? '' : 's'} verified @ ₦5,000 each
                </div>
              </div>

              {/* 3 Mini Float Breakdown Pills */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '8px',
                  marginTop: '18px',
                  paddingTop: '14px',
                  borderTop: '1px solid rgba(255,255,255,0.14)',
                }}
              >
                <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '14px', padding: '10px' }}>
                  <div style={{ fontSize: '10px', color: '#A7F3D0', fontWeight: 700 }}>Approved</div>
                  <div style={{ fontSize: '14px', fontWeight: 900, marginTop: '2px' }}>
                    ₦{approvedFloat.toLocaleString()}
                  </div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '14px', padding: '10px' }}>
                  <div style={{ fontSize: '10px', color: '#FDE68A', fontWeight: 700 }}>Pending</div>
                  <div style={{ fontSize: '14px', fontWeight: 900, marginTop: '2px' }}>
                    ₦{pendingFloat.toLocaleString()}
                  </div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '14px', padding: '10px' }}>
                  <div style={{ fontSize: '10px', color: '#FCA5A5', fontWeight: 700 }}>Withheld</div>
                  <div style={{ fontSize: '14px', fontWeight: 900, marginTop: '2px' }}>
                    ₦{withheldFloat.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Primary Quick Action Buttons */}
            <div style={{ display: 'grid', gridTemplateColumns: onInviteAgent ? '1fr 1fr 1fr' : '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => onRecruitAgent && onRecruitAgent(manager)}
                style={{
                  padding: '13px 8px',
                  borderRadius: '18px',
                  background: '#064E3B',
                  color: '#FFFFFF',
                  border: 'none',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  boxShadow: '0 6px 16px rgba(6, 78, 59, 0.2)',
                }}
              >
                <Plus size={15} />
                <span>Recruit</span>
              </button>
              {onInviteAgent && (
                <button
                  type="button"
                  onClick={() => onInviteAgent(manager)}
                  style={{
                    padding: '13px 8px',
                    borderRadius: '18px',
                    background: '#ECFDF5',
                    color: '#064E3B',
                    border: '1.5px solid #6EE7B7',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '5px',
                  }}
                >
                  <span>✉️ Invite Link</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShopFilter(pendingStores.length > 0 ? 'PENDING' : 'ALL');
                  setActiveTab('SHOPS');
                }}
                style={{
                  padding: '13px 8px',
                  borderRadius: '18px',
                  background: pendingStores.length > 0 ? '#FFFBEB' : '#FFFFFF',
                  color: pendingStores.length > 0 ? '#92400E' : '#064E3B',
                  border: `1.5px solid ${pendingStores.length > 0 ? '#F59E0B' : 'rgba(6,78,59,0.2)'}`,
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                }}
              >
                <Store size={15} />
                <span>{pendingStores.length > 0 ? `Audit (${pendingStores.length})` : 'Audits'}</span>
              </button>
            </div>

            {/* 2x2 Tap-Through KPI Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setActiveTab('AGENTS')}
                style={{
                  ...surfaceCard,
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
                    Field Agents
                  </span>
                  <Users size={16} color="#0F766E" />
                </div>
                <div style={{ fontSize: '26px', fontWeight: 900, color: '#022C22', fontFamily: "'Outfit', sans-serif" }}>
                  {territoryAgents.length}
                </div>
                <div style={{ fontSize: '11.5px', color: '#059669', fontWeight: 700 }}>
                  {activeAgentsCount} Active on field →
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShopFilter('PENDING');
                  setActiveTab('SHOPS');
                }}
                style={{
                  ...surfaceCard,
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  borderColor: pendingStores.length > 0 ? '#FCD34D' : 'rgba(15, 23, 42, 0.06)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#B45309', textTransform: 'uppercase' }}>
                    Pending Audits
                  </span>
                  <Clock size={16} color="#D97706" />
                </div>
                <div style={{ fontSize: '26px', fontWeight: 900, color: '#B45309', fontFamily: "'Outfit', sans-serif" }}>
                  {pendingStores.length}
                </div>
                <div style={{ fontSize: '11.5px', color: '#92400E', fontWeight: 700 }}>
                  Needs sign-off →
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShopFilter('APPROVED');
                  setActiveTab('SHOPS');
                }}
                style={{
                  ...surfaceCard,
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#047857', textTransform: 'uppercase' }}>
                    Right Shops
                  </span>
                  <CheckCircle2 size={16} color="#059669" />
                </div>
                <div style={{ fontSize: '26px', fontWeight: 900, color: '#047857', fontFamily: "'Outfit', sans-serif" }}>
                  {rightStores.length}
                </div>
                <div style={{ fontSize: '11.5px', color: '#64748B', fontWeight: 600 }}>
                  {wrongStores.length} flagged wrong
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrdersSubTab('ORDERS');
                  setActiveTab('ORDERS');
                }}
                style={{
                  ...surfaceCard,
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
                    Live Orders
                  </span>
                  <Package size={16} color="#2563EB" />
                </div>
                <div style={{ fontSize: '26px', fontWeight: 900, color: '#0F172A', fontFamily: "'Outfit', sans-serif" }}>
                  {territoryOrders.length}
                </div>
                <div style={{ fontSize: '11.5px', color: '#2563EB', fontWeight: 700 }}>
                  Territory ledger →
                </div>
              </button>
            </div>

            {/* Quick Audit Queue Preview on Home */}
            <div style={surfaceCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ fontSize: '14px', fontWeight: 900, color: '#022C22' }}>
                  {pendingStores.length > 0 ? `Awaiting Your Audit (${pendingStores.length})` : 'Recent Onboarded Shops'}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('SHOPS')}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#0F766E',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '2px',
                  }}
                >
                  <span>View All</span>
                  <ChevronRight size={14} />
                </button>
              </div>

              {territoryStores.length === 0 ? (
                <div style={{ padding: '20px 12px', textAlign: 'center', background: '#F8FAFC', borderRadius: '14px', fontSize: '12.5px', color: '#64748B' }}>
                  No shops onboarded under your field agents yet. Tap <strong>Recruit Agent</strong> to start growing your hub.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {(pendingStores.length > 0 ? pendingStores : territoryStores).slice(0, 3).map((store) => {
                    const audit = shopAuditDecisions[store.id];
                    const isApproved = audit?.status === 'APPROVED';
                    const isFlagged = audit?.status === 'FLAGGED_WRONG';
                    return (
                      <div
                        key={store.id}
                        style={{
                          padding: '12px 14px',
                          borderRadius: '16px',
                          background: '#F8FAFC',
                          border: '1px solid rgba(15, 23, 42, 0.06)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>{store.name}</div>
                            <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
                              {store.district || store.address} • Agent: <strong>{store.agentStaffId}</strong>
                            </div>
                          </div>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: '999px',
                              background: isApproved ? '#DCFCE7' : isFlagged ? '#FEE2E2' : '#FEF3C7',
                              color: isApproved ? '#15803D' : isFlagged ? '#B91C1C' : '#92400E',
                              flexShrink: 0,
                            }}
                          >
                            {isApproved ? 'Right ✓' : isFlagged ? 'Wrong ✗' : 'Pending'}
                          </span>
                        </div>
                        {!audit && (
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => onApproveShop && onApproveShop(store)}
                              style={{
                                padding: '9px',
                                borderRadius: '11px',
                                background: '#059669',
                                color: '#FFFFFF',
                                border: 'none',
                                fontSize: '12px',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              ✓ Approve Right
                            </button>
                            <button
                              type="button"
                              onClick={() => onFlagShop && onFlagShop(store)}
                              style={{
                                padding: '9px',
                                borderRadius: '11px',
                                background: '#FFFFFF',
                                color: '#DC2626',
                                border: '1.5px solid #FCA5A5',
                                fontSize: '12px',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              ✕ Flag Wrong
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* =============================================================== */}
        {/* TAB 2: FIELD AGENTS ROSTER                                      */}
        {/* =============================================================== */}
        {activeTab === 'AGENTS' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
              <div>
                <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0, color: '#022C22', fontFamily: "'Outfit', sans-serif" }}>
                  Field Agents ({territoryAgents.length})
                </h2>
                <div style={{ fontSize: '12px', color: '#64748B' }}>
                  Manage, inspect &amp; recruit ground agents
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                {onInviteAgent && (
                  <button
                    type="button"
                    onClick={() => onInviteAgent(manager)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '14px',
                      background: '#ECFDF5',
                      color: '#064E3B',
                      border: '1.5px solid #6EE7B7',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ✉️ Invite
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRecruitAgent && onRecruitAgent(manager)}
                  style={{
                    padding: '10px 13px',
                    borderRadius: '14px',
                    background: '#064E3B',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Plus size={14} />
                  <span>Recruit</span>
                </button>
              </div>
            </div>

            {/* Search & Status Pills */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ position: 'relative' }}>
                <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  value={agentSearch}
                  onChange={(e) => setAgentSearch(e.target.value)}
                  placeholder="Search agent name, ID, phone, district..."
                  style={{
                    width: '100%',
                    padding: '12px 14px 12px 40px',
                    borderRadius: '16px',
                    border: '1px solid rgba(15, 23, 42, 0.08)',
                    background: '#FFFFFF',
                    fontSize: '14px',
                    color: '#0F172A',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '8px', overflowX: 'auto' }}>
                {[
                  { id: 'ALL', label: `All (${territoryAgents.length})` },
                  { id: 'ACTIVE', label: `Active (${activeAgentsCount})` },
                  { id: 'RESTRICTED', label: `Restricted (${territoryAgents.length - activeAgentsCount})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAgentStatusFilter(f.id)}
                    style={{
                      padding: '7px 14px',
                      borderRadius: '999px',
                      border: 'none',
                      background: agentStatusFilter === f.id ? '#022C22' : '#FFFFFF',
                      color: agentStatusFilter === f.id ? '#FFFFFF' : '#475569',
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
            </div>

            {filteredAgents.length === 0 ? (
              <div style={{ ...surfaceCard, textAlign: 'center', padding: '36px 20px' }}>
                <div style={{ fontSize: '36px', marginBottom: '10px' }}>🚶</div>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#022C22' }}>
                  {territoryAgents.length === 0 ? 'No Field Agents Yet' : 'No Matching Agents'}
                </div>
                <p style={{ fontSize: '12.5px', color: '#64748B', margin: '6px 0 18px', lineHeight: 1.5 }}>
                  Recruit ground agents under {manager.territoryName} to onboard supermarkets, groceries, and pharmacies.
                </p>
                <button
                  type="button"
                  onClick={() => onRecruitAgent && onRecruitAgent(manager)}
                  style={{
                    padding: '11px 18px',
                    borderRadius: '12px',
                    background: '#064E3B',
                    color: '#FFFFFF',
                    border: 'none',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  + Recruit First Field Agent
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredAgents.map((agent) => {
                  const agentStores = stores.filter((s) => s.agentStaffId === agent.agentStaffId);
                  const aRight = agentStores.filter((s) => shopAuditDecisions[s.id]?.status === 'APPROVED').length;
                  const aWrong = agentStores.filter((s) => shopAuditDecisions[s.id]?.status === 'FLAGGED_WRONG').length;
                  const aPending = agentStores.filter((s) => !shopAuditDecisions[s.id]).length;
                  const target = Number(agent.monthlyTargetStores) || 25;
                  const pct = Math.min(100, Math.round((agentStores.length / target) * 100));
                  const isDeactivated = ['RESTRICTED', 'DEACTIVATED', 'SUSPENDED', 'INACTIVE'].includes(
                    String(agent.status || 'ACTIVE').toUpperCase()
                  );

                  return (
                    <div
                      key={agent.id || agent.agentStaffId}
                      style={{
                        ...surfaceCard,
                        borderLeft: `4px solid ${isDeactivated ? '#EF4444' : '#0F766E'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '10px',
                                fontWeight: 800,
                                padding: '3px 8px',
                                borderRadius: '999px',
                                background: isDeactivated ? '#FEE2E2' : '#DCFCE7',
                                color: isDeactivated ? '#B91C1C' : '#15803D',
                              }}
                            >
                              {isDeactivated ? '🚫 Restricted' : '● Active'}
                            </span>
                            <span style={{ fontSize: '11px', fontWeight: 800, color: '#0F766E' }}>
                              {agent.agentStaffId}
                            </span>
                          </div>
                          <div style={{ fontSize: '16px', fontWeight: 900, color: '#0F172A', marginTop: '6px' }}>
                            {agent.fullName}
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                            {agent.assignedDistricts || manager.assignedDistricts}
                          </div>
                        </div>

                        {agent.phone && (
                          <a
                            href={`tel:${agent.phone}`}
                            style={{
                              width: '38px',
                              height: '38px',
                              borderRadius: '12px',
                              background: '#ECFDF5',
                              color: '#047857',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              textDecoration: 'none',
                            }}
                            title={`Call ${agent.fullName}`}
                          >
                            <Phone size={16} />
                          </a>
                        )}
                      </div>

                      {/* Target Progress Box */}
                      <div style={{ background: '#F8FAFC', borderRadius: '14px', padding: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: 700, marginBottom: '6px' }}>
                          <span style={{ color: '#475569' }}>Target: {target} shops</span>
                          <span style={{ color: '#064E3B', fontWeight: 800 }}>
                            {agentStores.length} onboarded ({pct}%)
                          </span>
                        </div>
                        <div style={{ width: '100%', height: '7px', borderRadius: '999px', background: '#E2E8F0', overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: '#0F766E', borderRadius: '999px' }} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginTop: '8px', fontWeight: 800 }}>
                          <span style={{ color: '#059669' }}>✅ Right: {aRight}</span>
                          <span style={{ color: '#DC2626' }}>❌ Wrong: {aWrong}</span>
                          <span style={{ color: '#D97706' }}>⏳ Pending: {aPending}</span>
                        </div>
                      </div>

                      {/* Manager Action Rows */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '7px' }}>
                        <button
                          type="button"
                          onClick={() => onOpenAgentDossier && onOpenAgentDossier(agent)}
                          style={{
                            padding: '9px 6px',
                            borderRadius: '11px',
                            background: '#F0FDFA',
                            border: '1px solid #99F6E4',
                            color: '#0F766E',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px',
                          }}
                        >
                          <FileText size={13} />
                          <span>Dossier</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAgentLogs && onOpenAgentLogs(agent)}
                          style={{
                            padding: '9px 6px',
                            borderRadius: '11px',
                            background: '#FFFBEB',
                            border: '1px solid #FDE68A',
                            color: '#92400E',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px',
                          }}
                        >
                          <Activity size={13} />
                          <span>Logs</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEnterAgentMobile && onEnterAgentMobile(agent)}
                          style={{
                            padding: '9px 6px',
                            borderRadius: '11px',
                            background: '#064E3B',
                            border: 'none',
                            color: '#FFFFFF',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px',
                          }}
                        >
                          <Smartphone size={13} />
                          <span>App View</span>
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px' }}>
                        <button
                          type="button"
                          onClick={() => onToggleAgentStatus && onToggleAgentStatus(agent.agentStaffId)}
                          style={{
                            padding: '9px 8px',
                            borderRadius: '11px',
                            background: isDeactivated ? '#DCFCE7' : '#FEF3C7',
                            border: `1px solid ${isDeactivated ? '#86EFAC' : '#FDE68A'}`,
                            color: isDeactivated ? '#15803D' : '#92400E',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                          }}
                        >
                          {isDeactivated ? <Unlock size={13} /> : <Lock size={13} />}
                          <span>{isDeactivated ? 'Unrestrict' : 'Restrict'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveAgent && onRemoveAgent(agent)}
                          style={{
                            padding: '9px 8px',
                            borderRadius: '11px',
                            background: '#FEF2F2',
                            border: '1px solid #FECACA',
                            color: '#DC2626',
                            fontSize: '11.5px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                          }}
                        >
                          <Trash2 size={13} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* =============================================================== */}
        {/* TAB 3: GROUND SHOP AUDITS (RIGHT VS WRONG QUALITY CONTROL)      */}
        {/* =============================================================== */}
        {activeTab === 'SHOPS' && (
          <>
            <div>
              <h2 style={{ fontSize: '19px', fontWeight: 900, margin: 0, color: '#022C22', fontFamily: "'Outfit', sans-serif" }}>
                Ground Shop Audits ({territoryStores.length})
              </h2>
              <div style={{ fontSize: '12px', color: '#64748B' }}>
                Verify physical stores &amp; GPS pins to unlock or withhold ₦5,000 float
              </div>
            </div>

            <div style={{ position: 'relative' }}>
              <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                value={shopSearch}
                onChange={(e) => setShopSearch(e.target.value)}
                placeholder="Search shop name, district, agent ID..."
                style={{
                  width: '100%',
                  padding: '12px 14px 12px 40px',
                  borderRadius: '16px',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  background: '#FFFFFF',
                  fontSize: '14px',
                  color: '#0F172A',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Audit Filter Chips */}
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '2px' }}>
              {[
                { id: 'ALL', label: `All (${territoryStores.length})` },
                { id: 'PENDING', label: `⏳ Pending (${pendingStores.length})` },
                { id: 'APPROVED', label: `✅ Right (${rightStores.length})` },
                { id: 'FLAGGED', label: `❌ Wrong (${wrongStores.length})` },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setShopFilter(chip.id)}
                  style={{
                    padding: '8px 13px',
                    borderRadius: '999px',
                    border: 'none',
                    background: shopFilter === chip.id ? '#022C22' : '#FFFFFF',
                    color: shopFilter === chip.id ? '#FFFFFF' : '#475569',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {filteredStores.length === 0 ? (
              <div style={{ ...surfaceCard, textAlign: 'center', padding: '36px 20px' }}>
                <div style={{ fontSize: '34px', marginBottom: '8px' }}>🏪</div>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#022C22' }}>
                  {territoryStores.length === 0
                    ? 'No Shops Onboarded Yet'
                    : `No Shops in "${shopFilter}" Filter`}
                </div>
                <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '6px', lineHeight: 1.5 }}>
                  {territoryStores.length === 0
                    ? 'Shops onboarded by your supervised field agents appear here automatically for GPS and quality sign-off.'
                    : 'Switch filter tabs above to view other onboarded shops.'}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredStores.map((store) => {
                  const audit = shopAuditDecisions[store.id];
                  const isApproved = audit?.status === 'APPROVED';
                  const isFlagged = audit?.status === 'FLAGGED_WRONG';

                  return (
                    <div
                      key={store.id}
                      style={{
                        ...surfaceCard,
                        borderLeft: `4px solid ${isApproved ? '#059669' : isFlagged ? '#DC2626' : '#D97706'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div style={{ minWidth: 0 }}>
                          <span
                            style={{
                              display: 'inline-block',
                              fontSize: '10px',
                              fontWeight: 800,
                              padding: '3px 9px',
                              borderRadius: '999px',
                              background: isApproved ? '#DCFCE7' : isFlagged ? '#FEE2E2' : '#FEF3C7',
                              color: isApproved ? '#15803D' : isFlagged ? '#B91C1C' : '#92400E',
                              marginBottom: '6px',
                            }}
                          >
                            {isApproved ? '✅ RIGHT & APPROVED' : isFlagged ? '❌ FLAGGED WRONG' : '⏳ PENDING AUDIT'}
                          </span>
                          <div style={{ fontSize: '16px', fontWeight: 900, color: '#0F172A' }}>
                            {store.name}
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748B', marginTop: '3px' }}>
                            {store.category || 'Marketplace Store'} • {store.district || store.address}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openGoogleMapsPin(store.lat || store.latitude, store.lng || store.longitude, store.name)}
                          style={{
                            padding: '7px 10px',
                            borderRadius: '11px',
                            background: '#EFF6FF',
                            border: '1px solid #BFDBFE',
                            color: '#1D4ED8',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            flexShrink: 0,
                          }}
                          title="Verify GPS Pin on Google Maps"
                        >
                          <MapPin size={13} />
                          <span>Map</span>
                          <ExternalLink size={11} />
                        </button>
                      </div>

                      <div style={{ background: '#F8FAFC', borderRadius: '12px', padding: '10px 12px', fontSize: '12px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div>
                          Field Agent: <strong style={{ color: '#064E3B' }}>{store.agentStaffId || 'Ground Team'}</strong>
                        </div>
                        {isApproved && (
                          <div style={{ color: '#047857', fontWeight: 700 }}>
                            ✓ ₦5,000 Commission Float Confirmed
                          </div>
                        )}
                        {isFlagged && (
                          <div style={{ color: '#DC2626', fontWeight: 700 }}>
                            ✗ Reason: {audit.reason || 'Flagged non-compliant'}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => onApproveShop && onApproveShop(store)}
                          style={{
                            padding: '11px 10px',
                            borderRadius: '12px',
                            background: isApproved ? '#ECFDF5' : '#059669',
                            border: isApproved ? '1.5px solid #6EE7B7' : 'none',
                            color: isApproved ? '#047857' : '#FFFFFF',
                            fontSize: '12px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                          }}
                        >
                          <Check size={14} />
                          <span>{isApproved ? 'Approved ✓' : 'Approve Right'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onFlagShop && onFlagShop(store)}
                          style={{
                            padding: '11px 10px',
                            borderRadius: '12px',
                            background: isFlagged ? '#FEF2F2' : '#FFFFFF',
                            border: `1.5px solid ${isFlagged ? '#FCA5A5' : '#EF4444'}`,
                            color: '#DC2626',
                            fontSize: '12px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px',
                          }}
                        >
                          <X size={14} />
                          <span>{isFlagged ? 'Edit Flag' : 'Flag Wrong'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* =============================================================== */}
        {/* TAB 4: LIVE TERRITORY ORDERS & FLOAT LEDGER                     */}
        {/* =============================================================== */}
        {activeTab === 'ORDERS' && (
          <>
            {/* Segmented Toggle: Orders vs Commission Float */}
            <div
              style={{
                background: '#E2E8F0',
                padding: '4px',
                borderRadius: '16px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px',
              }}
            >
              <button
                type="button"
                onClick={() => setOrdersSubTab('ORDERS')}
                style={{
                  padding: '10px',
                  borderRadius: '12px',
                  border: 'none',
                  background: ordersSubTab === 'ORDERS' ? '#FFFFFF' : 'transparent',
                  color: ordersSubTab === 'ORDERS' ? '#022C22' : '#475569',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: ordersSubTab === 'ORDERS' ? '0 2px 8px rgba(15,23,42,0.08)' : 'none',
                }}
              >
                📦 Territory Orders ({territoryOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrdersSubTab('FLOAT')}
                style={{
                  padding: '10px',
                  borderRadius: '12px',
                  border: 'none',
                  background: ordersSubTab === 'FLOAT' ? '#FFFFFF' : 'transparent',
                  color: ordersSubTab === 'FLOAT' ? '#022C22' : '#475569',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: ordersSubTab === 'FLOAT' ? '0 2px 8px rgba(15,23,42,0.08)' : 'none',
                }}
              >
                💰 Float Governance
              </button>
            </div>

            {ordersSubTab === 'ORDERS' ? (
              territoryOrders.length === 0 ? (
                <div style={{ ...surfaceCard, textAlign: 'center', padding: '40px 20px' }}>
                  <div style={{ fontSize: '36px', marginBottom: '8px' }}>📦</div>
                  <div style={{ fontSize: '15px', fontWeight: 900, color: '#022C22' }}>
                    No Active Territory Orders
                  </div>
                  <p style={{ fontSize: '12.5px', color: '#64748B', marginTop: '6px', lineHeight: 1.5 }}>
                    Orders placed at shops onboarded by your field agents appear here live.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {territoryOrders.slice(0, 25).map((ord) => (
                    <div
                      key={ord.id}
                      style={{
                        ...surfaceCard,
                        padding: '15px 16px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13.5px', fontWeight: 900, color: '#0F172A' }}>
                          #{ord.id} • {ord.storeName || ord.vendorName || 'Territory Store'}
                        </div>
                        <div style={{ fontSize: '12px', color: '#64748B', marginTop: '3px' }}>
                          {ord.customerName || 'Customer'} • {ord.deliveryAddress || ord.customerAddress || 'Abuja'}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: '14px', fontWeight: 900, color: '#064E3B' }}>
                          ₦{Number(ord.total || ord.totalAmount || 0).toLocaleString()}
                        </div>
                        <span
                          style={{
                            display: 'inline-block',
                            marginTop: '3px',
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: '#ECFDF5',
                            color: '#047857',
                          }}
                        >
                          {ord.status || 'Active'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div
                  style={{
                    ...surfaceCard,
                    background: 'linear-gradient(135deg, #064E3B 0%, #0F766E 100%)',
                    color: '#FFFFFF',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', fontWeight: 800, color: '#99F6E4', textTransform: 'uppercase' }}>
                    <Wallet size={14} />
                    <span>Total Approved Float</span>
                  </div>
                  <div style={{ fontSize: '30px', fontWeight: 900, marginTop: '6px', fontFamily: "'Outfit', sans-serif" }}>
                    ₦{approvedFloat.toLocaleString()}.00
                  </div>
                  <div style={{ fontSize: '12px', color: '#CCFBF1', marginTop: '4px' }}>
                    {rightStores.length} compliant right shop{rightStores.length === 1 ? '' : 's'} × ₦5,000
                  </div>
                </div>

                <div style={{ ...surfaceCard, borderLeft: '4px solid #D97706' }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: '#B45309', textTransform: 'uppercase' }}>
                    Pending Audit Float
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, color: '#D97706', marginTop: '4px', fontFamily: "'Outfit', sans-serif" }}>
                    ₦{pendingFloat.toLocaleString()}.00
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '3px' }}>
                    {pendingStores.length} shop{pendingStores.length === 1 ? '' : 's'} awaiting your physical audit sign-off
                  </div>
                </div>

                <div style={{ ...surfaceCard, borderLeft: '4px solid #DC2626' }}>
                  <div style={{ fontSize: '11px', fontWeight: 800, color: '#B91C1C', textTransform: 'uppercase' }}>
                    Withheld Float (Wrong Shops)
                  </div>
                  <div style={{ fontSize: '26px', fontWeight: 900, color: '#DC2626', marginTop: '4px', fontFamily: "'Outfit', sans-serif" }}>
                    ₦{withheldFloat.toLocaleString()}.00
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748B', marginTop: '3px' }}>
                    {wrongStores.length} shop{wrongStores.length === 1 ? '' : 's'} flagged non-compliant (float protected)
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* =============================================================== */}
        {/* TAB 5: MANAGER PROFILE                                          */}
        {/* =============================================================== */}
        {activeTab === 'PROFILE' && (
          <div style={surfaceCard}>
            <div style={{ textAlign: 'center', paddingBottom: '16px', borderBottom: '1px solid #F1F5F9' }}>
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
                  margin: '0 auto 12px',
                }}
              >
                {initials || 'MG'}
              </div>
              <div style={{ fontSize: '19px', fontWeight: 900, color: '#022C22', fontFamily: "'Outfit', sans-serif" }}>
                {mgrName}
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', fontWeight: 700, color: '#0F766E', marginTop: '4px' }}>
                <ShieldCheck size={14} />
                <span>Verified Regional Manager • {mgrStaffId}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '16px', fontSize: '13px' }}>
              {[
                { label: 'Manager Staff ID', value: mgrStaffId },
                { label: 'Territory Hub', value: manager.territoryName || '—' },
                { label: 'Assigned Districts', value: manager.assignedDistricts || '—' },
                { label: 'Email', value: manager.email || '—' },
                { label: 'Phone', value: manager.phone || '—' },
                { label: 'Supervised Agents', value: `${territoryAgents.length} (${activeAgentsCount} active)` },
                { label: 'Approved Float', value: `₦${approvedFloat.toLocaleString()}` },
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

            {isCeoSurveillance && onViewManagerAuditTrail && (
              <button
                type="button"
                onClick={() => onViewManagerAuditTrail(manager)}
                style={{
                  width: '100%',
                  marginTop: '16px',
                  padding: '13px',
                  borderRadius: '14px',
                  background: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  color: '#92400E',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                📜 View Live Activity Trail
              </button>
            )}

            <button
              type="button"
              onClick={isCeoSurveillance ? onExitToHQ : onLogout}
              style={{
                width: '100%',
                marginTop: '12px',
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
              {isCeoSurveillance ? '← Exit to Executive HQ' : 'Sign Out'}
            </button>
          </div>
        )}
      </main>

      {/* Floating Glassmorphic Native-App Bottom Dock (5 Manager Tabs) */}
      <div
        style={{
          position: 'fixed',
          bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          left: '12px',
          right: '12px',
          zIndex: 50,
          pointerEvents: 'none',
        }}
      >
        <nav
          aria-label="Regional Manager Mobile Navigation"
          style={{
            maxWidth: '480px',
            margin: '0 auto',
            background: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
            borderRadius: '26px',
            padding: '6px',
            border: '1px solid rgba(15, 23, 42, 0.08)',
            boxShadow: '0 14px 36px rgba(2, 44, 34, 0.14)',
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            gap: '3px',
            pointerEvents: 'auto',
          }}
        >
          {[
            { id: 'HOME', label: 'Home', icon: Home },
            { id: 'AGENTS', label: 'Agents', icon: Users },
            { id: 'SHOPS', label: 'Shops', icon: Store, badge: pendingStores.length },
            { id: 'ORDERS', label: 'Orders', icon: Package },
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
                  position: 'relative',
                  padding: '9px 2px',
                  borderRadius: '20px',
                  border: 'none',
                  background: active ? '#022C22' : 'transparent',
                  color: active ? '#FFFFFF' : '#64748B',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '3px',
                  fontSize: '10px',
                  fontWeight: active ? 800 : 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                <Icon size={18} strokeWidth={active ? 2.4 : 2} />
                <span>{tab.label}</span>
                {tab.badge > 0 && !active && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '5px',
                      right: '10px',
                      minWidth: '16px',
                      height: '16px',
                      padding: '0 4px',
                      borderRadius: '999px',
                      background: '#D97706',
                      color: '#FFFFFF',
                      fontSize: '9px',
                      fontWeight: 900,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
