import React, { useState } from 'react';
import { X, Copy, Eye, EyeOff, ArrowRight, ShieldAlert } from 'lucide-react';

export default function ManagerDetailsModal({
  manager,
  staffRecord,
  password,
  agents = [],
  stores = [],
  activityLogs = [],
  onClose,
  onEnterDashboard,
  onViewAuditTrail,
  onSelectAgent,
  onToggleRestrict,
  onRemoveManager,
}) {
  const [showPwd, setShowPwd] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  if (!manager) return null;

  const mgrIdUp = String(manager.staffId || '').toUpperCase();
  const isRestricted = ['RESTRICTED', 'SUSPENDED', 'INACTIVE', 'DEACTIVATED'].includes(
    String(manager.status || staffRecord?.status || 'ACTIVE').toUpperCase()
  );

  const email = manager.email || staffRecord?.email || 'Not provided';
  const phone = manager.phone || staffRecord?.phone || 'Not provided';
  const managerType = staffRecord?.position || manager.title || 'Regional Territory Manager';

  // Agents supervised by this manager
  const territoryAgents = (Array.isArray(agents) ? agents : []).filter(
    (a) =>
      String(a.managerId || '').toUpperCase() === mgrIdUp ||
      (manager.territoryId && a.territoryId === manager.territoryId)
  );
  const agentIdSet = new Set(
    territoryAgents.map((a) => String(a.agentStaffId || '').toUpperCase()).filter(Boolean)
  );

  const safeStores = Array.isArray(stores) ? stores : [];

  // 1. Stores brought in directly by this manager
  const managerDirectStores = safeStores.filter((s) => {
    const aId = String(s.agentStaffId || s.referralCode || s.onboardedBy || '').toUpperCase();
    return aId && aId === mgrIdUp;
  });

  // 2. Stores brought in by field agents under this manager
  const agentOnboardedStores = safeStores.filter((s) => {
    const aId = String(s.agentStaffId || s.referralCode || '').toUpperCase();
    return aId && !aId.startsWith('HQ-') && aId !== mgrIdUp && agentIdSet.has(aId);
  });

  const totalStoresCount = managerDirectStores.length + agentOnboardedStores.length;
  const overridePerStore = Number(manager.managerOverridePerStore) || 1500;
  const directRatePerStore = 5000;
  const estimatedCommission =
    managerDirectStores.length * directRatePerStore + agentOnboardedStores.length * overridePerStore;

  const recentLogs = (Array.isArray(activityLogs) ? activityLogs : []).filter((l) => {
    const idMatch = String(l.staffId || '').toUpperCase() === mgrIdUp;
    const targetMatch = String(l.targetEntity || '').toUpperCase().includes(mgrIdUp);
    return idMatch || targetMatch;
  });

  const handleCopy = (text, key) => {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(String(text || ''));
      }
      setCopiedField(key);
      setTimeout(() => setCopiedField(''), 2000);
    } catch {}
  };

  const fullLoginBlock = `GETIT Regional Manager Login\nPortal: https://admin.getitng.com\nStaff ID / Code: ${manager.staffId}\nEmail: ${email}\nPassword: ${password || '—'}`;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(5px)',
        zIndex: 10060,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#FFFFFF',
          borderRadius: '20px',
          maxWidth: '820px',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '24px',
          boxShadow: '0 28px 80px rgba(0,0,0,0.35)',
          border: `2px solid ${isRestricted ? '#FCA5A5' : '#0F766E'}`,
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            borderBottom: '1.5px solid #E2E8F0',
            paddingBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '14px',
                background: isRestricted ? '#FEE2E2' : 'linear-gradient(135deg, #042F2E 0%, #0F766E 100%)',
                color: isRestricted ? '#B91C1C' : '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '22px',
                fontWeight: 900,
                flexShrink: 0,
              }}
            >
              {(manager.fullName || 'M').charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: '19px', fontWeight: 900, color: '#0F172A', margin: 0 }}>
                  {manager.fullName}
                </h2>
                <span
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: isRestricted ? '#FEE2E2' : '#DCFCE7',
                    color: isRestricted ? '#B91C1C' : '#15803D',
                  }}
                >
                  {isRestricted ? '🚫 RESTRICTED' : '● ACTIVE'}
                </span>
                <span
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: '#CCFBF1',
                    color: '#0F766E',
                  }}
                >
                  {manager.territoryName || 'Regional Hub'}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px', fontWeight: 600 }}>
                {managerType} • Districts: <strong>{manager.assignedDistricts || 'Assigned Territory'}</strong>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#F1F5F9',
              border: 'none',
              borderRadius: '8px',
              padding: '6px',
              cursor: 'pointer',
              color: '#475569',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Contact & Login Credentials Panel */}
        <div
          style={{
            background: '#F8FAFC',
            border: '1.5px solid #CBD5E1',
            borderRadius: '14px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ fontSize: '12px', fontWeight: 900, color: '#0F766E', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              🔐 Contact &amp; Login Credentials
            </div>
            <button
              type="button"
              onClick={() => handleCopy(fullLoginBlock, 'all')}
              style={{
                padding: '5px 10px',
                borderRadius: '7px',
                background: '#0F766E',
                color: '#FFFFFF',
                border: 'none',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <Copy size={12} />
              <span>{copiedField === 'all' ? 'Copied All!' : 'Copy All Login Info'}</span>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px', fontSize: '12px' }}>
            <div style={{ background: '#FFFFFF', padding: '10px 12px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748B' }}>MANAGER ID / REFERRAL CODE</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                <span style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '13px', color: '#0F766E' }}>
                  {manager.staffId}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(manager.staffId, 'id')}
                  style={{ background: 'transparent', border: 'none', color: '#0F766E', fontSize: '10.5px', fontWeight: 800, cursor: 'pointer' }}
                >
                  {copiedField === 'id' ? '✓' : 'Copy'}
                </button>
              </div>
            </div>

            <div style={{ background: '#FFFFFF', padding: '10px 12px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748B' }}>LOGIN PASSWORD</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                <span style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '12.5px', color: '#0F172A' }}>
                  {showPwd ? (password || '—') : '••••••••••••'}
                </span>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    style={{ background: 'transparent', border: 'none', color: '#475569', cursor: 'pointer', padding: 0 }}
                    title={showPwd ? 'Hide password' : 'Show password'}
                  >
                    {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(password || '', 'pwd')}
                    style={{ background: 'transparent', border: 'none', color: '#0F766E', fontSize: '10.5px', fontWeight: 800, cursor: 'pointer' }}
                  >
                    {copiedField === 'pwd' ? '✓' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>

            <div style={{ background: '#FFFFFF', padding: '10px 12px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748B' }}>EMAIL ADDRESS</div>
              <div style={{ fontWeight: 800, color: '#0F172A', marginTop: '4px', wordBreak: 'break-word' }}>{email}</div>
            </div>

            <div style={{ background: '#FFFFFF', padding: '10px 12px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748B' }}>PHONE NUMBER</div>
              <div style={{ fontWeight: 800, color: '#0F172A', marginTop: '4px' }}>{phone}</div>
            </div>
          </div>
        </div>

        {/* 4 Performance KPI Tiles */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
          <div style={{ background: '#EEF2FF', border: '1px solid #C7D2FE', borderRadius: '12px', padding: '12px 14px' }}>
            <div style={{ fontSize: '10px', fontWeight: 800, color: '#4338CA' }}>FIELD AGENTS UNDER MANAGER</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#1E1B4B', marginTop: '3px' }}>
              {territoryAgents.length}
            </div>
          </div>

          <div style={{ background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: '12px', padding: '12px 14px' }}>
            <div style={{ fontSize: '10px', fontWeight: 800, color: '#0F766E' }}>STORES BY MANAGER (DIRECT)</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#134E4A', marginTop: '3px' }}>
              {managerDirectStores.length}
            </div>
          </div>

          <div style={{ background: '#DCFCE7', border: '1px solid #86EFAC', borderRadius: '12px', padding: '12px 14px' }}>
            <div style={{ fontSize: '10px', fontWeight: 800, color: '#15803D' }}>STORES BY AGENTS UNDER MANAGER</div>
            <div style={{ fontSize: '22px', fontWeight: 900, color: '#14532D', marginTop: '3px' }}>
              {agentOnboardedStores.length}
            </div>
          </div>

          <div style={{ background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '12px', padding: '12px 14px' }}>
            <div style={{ fontSize: '10px', fontWeight: 800, color: '#92400E' }}>TOTAL STORES / EST. COMMISSION</div>
            <div style={{ fontSize: '18px', fontWeight: 900, color: '#78350F', marginTop: '3px' }}>
              {totalStoresCount} • ₦{estimatedCommission.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Field Agents Under This Manager (Clickable) */}
        <div>
          <h4 style={{ fontSize: '13.5px', fontWeight: 900, color: '#0F172A', margin: '0 0 8px' }}>
            🚶 Field Agents Under {manager.fullName} ({territoryAgents.length})
          </h4>
          {territoryAgents.length === 0 ? (
            <div style={{ padding: '16px', textAlign: 'center', background: '#F8FAFC', borderRadius: '10px', border: '1px dashed #CBD5E1', fontSize: '12px', color: '#64748B' }}>
              No field agents assigned under this manager yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '190px', overflowY: 'auto' }}>
              {territoryAgents.map((ag) => {
                const agStoresCount = safeStores.filter(
                  (s) => String(s.agentStaffId || '').toUpperCase() === String(ag.agentStaffId || '').toUpperCase()
                ).length;
                const agEarned = (agStoresCount || ag.totalOnboarded || 0) * (Number(ag.commissionPerStore) || 5000);
                return (
                  <div
                    key={ag.agentStaffId || ag.id}
                    onClick={() => onSelectAgent && onSelectAgent(ag)}
                    style={{
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                      cursor: 'pointer',
                    }}
                    title="Tap to open this Field Agent's full dossier"
                  >
                    <div>
                      <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0F172A' }}>
                        {ag.fullName}{' '}
                        <span style={{ fontSize: '10.5px', color: '#4338CA', fontFamily: 'monospace' }}>
                          ({ag.agentStaffId})
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                        📞 {ag.phone || '—'} • 📍 {ag.assignedDistricts || manager.assignedDistricts}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '12px', fontWeight: 900, color: '#0F766E' }}>
                        {agStoresCount} Shops • ₦{agEarned.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '10px', fontWeight: 800, color: '#4338CA' }}>View Agent ➔</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Activity Summary */}
        {recentLogs.length > 0 && (
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '12px', padding: '12px 14px' }}>
            <div style={{ fontSize: '11px', fontWeight: 900, color: '#92400E', marginBottom: '6px' }}>
              ⚡ RECENT ACTIVITY ({recentLogs.length})
            </div>
            {recentLogs.slice(0, 3).map((ev, i) => (
              <div key={ev.id || i} style={{ fontSize: '11.5px', color: '#78350F', marginBottom: '3px' }}>
                • <strong>{ev.actionType || 'ACTION'}</strong>: {ev.targetEntity || ev.reason}
              </div>
            ))}
          </div>
        )}

        {/* Bottom Action Bar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            borderTop: '1.5px solid #E2E8F0',
            paddingTop: '14px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onToggleRestrict && onToggleRestrict(manager)}
              style={{
                padding: '9px 14px',
                borderRadius: '8px',
                background: isRestricted ? '#DCFCE7' : '#FEF3C7',
                border: `1.5px solid ${isRestricted ? '#86EFAC' : '#F59E0B'}`,
                color: isRestricted ? '#15803D' : '#92400E',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {isRestricted ? '🔓 Unrestrict Account' : '🔒 Restrict Account'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (onRemoveManager) {
                  const removed = onRemoveManager(manager);
                  if (removed) onClose();
                }
              }}
              style={{
                padding: '9px 14px',
                borderRadius: '8px',
                background: '#FEE2E2',
                border: '1.5px solid #FCA5A5',
                color: '#B91C1C',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              🗑️ Remove Manager
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => onViewAuditTrail && onViewAuditTrail(manager)}
              style={{
                padding: '9px 14px',
                borderRadius: '8px',
                background: '#FEF3C7',
                border: '1px solid #FDE68A',
                color: '#78350F',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              📜 Live Activity Trail
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onEnterDashboard) onEnterDashboard(manager);
              }}
              style={{
                padding: '9px 16px',
                borderRadius: '8px',
                background: '#0F766E',
                border: 'none',
                color: '#FFFFFF',
                fontSize: '12px',
                fontWeight: 900,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span>🚀 Enter Manager Dashboard</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
