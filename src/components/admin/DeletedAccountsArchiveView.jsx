import React, { useState, useMemo } from 'react';
import { Search, RotateCcw, Eye, X, ShieldAlert, Archive, Users } from 'lucide-react';

const TYPE_META = {
  MANAGER: {
    label: 'Regional Manager',
    bg: '#CCFBF1',
    color: '#0F766E',
    border: '#99F6E4',
    icon: '🗺️',
  },
  AGENT: {
    label: 'Field Agent',
    bg: '#EEF2FF',
    color: '#4338CA',
    border: '#C7D2FE',
    icon: '🚶',
  },
  STAFF: {
    label: 'Staff Member',
    bg: '#FEF3C7',
    color: '#92400E',
    border: '#FDE68A',
    icon: '👤',
  },
};

function formatArchiveDate(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-NG', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

export default function DeletedAccountsArchiveView({
  archive = [],
  onRestore,
  brand = {},
}) {
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectRecord, setInspectRecord] = useState(null);

  const counts = useMemo(() => {
    const list = Array.isArray(archive) ? archive : [];
    return {
      total: list.length,
      managers: list.filter((r) => r.accountType === 'MANAGER').length,
      agents: list.filter((r) => r.accountType === 'AGENT').length,
      staff: list.filter((r) => r.accountType === 'STAFF').length,
    };
  }, [archive]);

  const filtered = useMemo(() => {
    const list = Array.isArray(archive) ? archive : [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((rec) => {
      if (roleFilter !== 'ALL' && rec.accountType !== roleFilter) return false;
      if (!q) return true;
      const haystack = [
        rec.fullName,
        rec.accountId,
        rec.email,
        rec.phone,
        rec.roleTitle,
        rec.territoryOrDepartment,
        rec.deletedBy,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [archive, roleFilter, searchQuery]);

  const cardStyle = {
    background: brand.cardBg || '#FFFFFF',
    borderRadius: '16px',
    padding: '22px 24px',
    border: `1px solid ${brand.cardBorder || '#E2E8F0'}`,
    boxShadow: brand.cardShadow || '0 4px 18px rgba(15, 23, 42, 0.04)',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Executive Header Banner */}
      <div
        style={{
          ...cardStyle,
          background: 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)',
          color: '#FFFFFF',
          border: '1px solid #334155',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '24px' }}>🗄️</span>
            <h2 style={{ fontSize: '20px', fontWeight: 900, margin: 0, color: '#FFFFFF' }}>
              Deleted Accounts Archive
            </h2>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: '999px',
                background: 'rgba(239, 68, 68, 0.2)',
                color: '#FCA5A5',
                border: '1px solid rgba(248, 113, 113, 0.35)',
              }}
            >
              SOFT-DELETED • LOGIN BLOCKED
            </span>
          </div>
          <p style={{ fontSize: '12.5px', color: '#CBD5E1', margin: '8px 0 0', maxWidth: '760px', lineHeight: 1.5 }}>
            Every removed Regional Manager, Field Agent, or Staff Member is safely archived here instead of being permanently erased. Archived accounts cannot log into the platform, and administrators can inspect their history or restore full access at any time.
          </p>
        </div>

        <div
          style={{
            padding: '10px 16px',
            borderRadius: '12px',
            background: 'rgba(255,255,255,0.08)',
            border: '1px solid rgba(255,255,255,0.14)',
            textAlign: 'right',
          }}
        >
          <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#94A3B8', textTransform: 'uppercase' }}>
            Retained Records
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#FFFFFF' }}>{counts.total}</div>
        </div>
      </div>

      {/* 4 Filterable KPI Tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px' }}>
        {[
          { key: 'ALL', label: 'All Archived Accounts', count: counts.total, color: '#334155', icon: '🗄️' },
          { key: 'MANAGER', label: 'Archived Managers', count: counts.managers, color: '#0F766E', icon: '🗺️' },
          { key: 'AGENT', label: 'Archived Field Agents', count: counts.agents, color: '#4338CA', icon: '🚶' },
          { key: 'STAFF', label: 'Archived Staff Team', count: counts.staff, color: '#B45309', icon: '👤' },
        ].map((tile) => {
          const active = roleFilter === tile.key;
          return (
            <div
              key={tile.key}
              onClick={() => setRoleFilter(tile.key)}
              style={{
                ...cardStyle,
                padding: '16px 18px',
                borderLeft: `4px solid ${tile.color}`,
                cursor: 'pointer',
                outline: active ? `2px solid ${tile.color}` : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', fontWeight: 800, color: tile.color, textTransform: 'uppercase' }}>
                  {tile.label}
                </span>
                <span style={{ fontSize: '16px' }}>{tile.icon}</span>
              </div>
              <div style={{ fontSize: '24px', fontWeight: 900, color: brand.textHeading || '#0F172A', marginTop: '6px' }}>
                {tile.count}
              </div>
            </div>
          );
        })}
      </div>

      {/* Archive Directory Table */}
      <div style={cardStyle}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '16px',
          }}
        >
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0, color: brand.textHeading || '#0F172A' }}>
              Archived Personnel Records ({filtered.length})
            </h3>
            <p style={{ fontSize: '12px', color: brand.textMuted || '#64748B', margin: '2px 0 0' }}>
              Click Restore Account to return any person to the active system and re-enable login access
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, ID, email, phone..."
                style={{
                  padding: '8px 12px 8px 34px',
                  borderRadius: '8px',
                  border: `1.5px solid ${brand.cardBorder || '#CBD5E1'}`,
                  fontSize: '12px',
                  outline: 'none',
                  width: '250px',
                }}
              />
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: '#64748B' }} />
            </div>

            <div style={{ display: 'inline-flex', gap: '6px' }}>
              {['ALL', 'MANAGER', 'AGENT', 'STAFF'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRoleFilter(tab)}
                  style={{
                    padding: '7px 12px',
                    borderRadius: '8px',
                    border: roleFilter === tab ? 'none' : `1px solid ${brand.cardBorder || '#CBD5E1'}`,
                    background: roleFilter === tab ? '#0F172A' : '#FFFFFF',
                    color: roleFilter === tab ? '#FFFFFF' : '#334155',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {tab === 'ALL' ? 'All' : tab === 'MANAGER' ? 'Managers' : tab === 'AGENT' ? 'Agents' : 'Staff'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div
            style={{
              padding: '44px 20px',
              textAlign: 'center',
              background: '#F8FAFC',
              borderRadius: '12px',
              border: '1.5px dashed #CBD5E1',
            }}
          >
            <Archive size={34} style={{ color: '#94A3B8', marginBottom: '10px' }} />
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#334155' }}>
              {counts.total === 0 ? 'No Deleted Accounts in Archive' : 'No Archived Accounts Match Your Filter'}
            </div>
            <p style={{ fontSize: '12.5px', color: '#64748B', margin: '6px auto 0', maxWidth: '460px' }}>
              {counts.total === 0
                ? 'When an administrator removes a Manager, Field Agent, or Staff Member, their complete record will automatically appear here for safekeeping and restoration.'
                : 'Try clearing the search query or switching the role filter above.'}
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr
                  style={{
                    background: '#F8FAFC',
                    borderBottom: `2px solid ${brand.cardBorder || '#E2E8F0'}`,
                    textAlign: 'left',
                    color: '#475569',
                  }}
                >
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Account & ID</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Role Type</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Contact Details</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Territory / Dept</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Removed On & By</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800, textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((rec) => {
                  const meta = TYPE_META[rec.accountType] || TYPE_META.STAFF;
                  return (
                    <tr
                      key={rec.archiveId}
                      style={{ borderBottom: `1px solid ${brand.cardBorderSubtle || '#F1F5F9'}` }}
                    >
                      <td style={{ padding: '12px 10px' }}>
                        <div style={{ fontWeight: 900, color: '#0F172A', fontSize: '13px' }}>{rec.fullName}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: 800,
                              padding: '1px 7px',
                              borderRadius: '4px',
                              background: '#F1F5F9',
                              color: '#334155',
                              fontFamily: 'monospace',
                            }}
                          >
                            {rec.accountId}
                          </span>
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 800,
                              padding: '1px 6px',
                              borderRadius: '4px',
                              background: '#FEE2E2',
                              color: '#B91C1C',
                            }}
                          >
                            ARCHIVED
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '12px 10px' }}>
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 800,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: meta.bg,
                            color: meta.color,
                            border: `1px solid ${meta.border}`,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <span>{meta.icon}</span>
                          <span>{meta.label}</span>
                        </span>
                        {rec.roleTitle && (
                          <div style={{ fontSize: '11px', color: '#64748B', marginTop: '3px', fontWeight: 600 }}>
                            {rec.roleTitle}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 10px' }}>
                        <div style={{ fontWeight: 700, color: '#1E293B' }}>{rec.email || '—'}</div>
                        <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>{rec.phone || '—'}</div>
                      </td>

                      <td style={{ padding: '12px 10px', color: '#334155', fontWeight: 600 }}>
                        {rec.territoryOrDepartment || '—'}
                      </td>

                      <td style={{ padding: '12px 10px' }}>
                        <div style={{ fontWeight: 700, color: '#0F172A' }}>{formatArchiveDate(rec.deletedAt)}</div>
                        <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                          By: {rec.deletedBy || 'Administrator'}
                        </div>
                      </td>

                      <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setInspectRecord(rec)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '7px',
                              background: '#F8FAFC',
                              border: '1px solid #CBD5E1',
                              color: '#334155',
                              fontSize: '11px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                            title="Inspect full archived account details"
                          >
                            <Eye size={13} />
                            <span>Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onRestore && onRestore(rec)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '7px',
                              background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                              border: 'none',
                              color: '#FFFFFF',
                              fontSize: '11px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              boxShadow: '0 2px 6px rgba(5, 150, 105, 0.28)',
                            }}
                            title="Restore this account back to the active system"
                          >
                            <RotateCcw size={13} />
                            <span>Restore Account</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Archived Record Inspection Modal */}
      {inspectRecord && (
        <div
          onClick={() => setInspectRecord(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#FFFFFF',
              borderRadius: '18px',
              maxWidth: '580px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.25)',
              maxHeight: '85vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#B91C1C', textTransform: 'uppercase' }}>
                  Archived Account Record • {inspectRecord.accountId}
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 900, margin: '4px 0 0', color: '#0F172A' }}>
                  {inspectRecord.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectRecord(null)}
                style={{
                  background: '#F1F5F9',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px',
                  cursor: 'pointer',
                  color: '#475569',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
                background: '#F8FAFC',
                padding: '14px',
                borderRadius: '12px',
                border: '1px solid #E2E8F0',
                fontSize: '12px',
              }}
            >
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B' }}>ACCOUNT TYPE</div>
                <div style={{ fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>
                  {(TYPE_META[inspectRecord.accountType] || TYPE_META.STAFF).label}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B' }}>POSITION / TITLE</div>
                <div style={{ fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>{inspectRecord.roleTitle || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B' }}>EMAIL</div>
                <div style={{ fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>{inspectRecord.email || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B' }}>PHONE</div>
                <div style={{ fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>{inspectRecord.phone || '—'}</div>
              </div>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B' }}>TERRITORY / DEPARTMENT</div>
                <div style={{ fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
                  {inspectRecord.territoryOrDepartment || '—'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B' }}>REMOVED ON</div>
                <div style={{ fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
                  {formatArchiveDate(inspectRecord.deletedAt)}
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B' }}>REMOVED BY</div>
                <div style={{ fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
                  {inspectRecord.deletedBy || 'Administrator'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
              <button
                type="button"
                onClick={() => setInspectRecord(null)}
                style={{
                  padding: '9px 16px',
                  borderRadius: '8px',
                  background: '#F1F5F9',
                  border: '1px solid #CBD5E1',
                  color: '#334155',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const rec = inspectRecord;
                  setInspectRecord(null);
                  if (onRestore) onRestore(rec);
                }}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                  border: 'none',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <RotateCcw size={14} />
                <span>Restore Account to Active System</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
