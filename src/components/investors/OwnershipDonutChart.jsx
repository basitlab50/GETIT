import React, { useState } from 'react';

/**
 * Reusable interactive SVG Donut Chart + Shareholder Table
 * Used for both Existing Shareholder Structure and Post-Sale Proposed Ownership.
 */
export default function OwnershipDonutChart({
  title,
  subtitle,
  shareholders = [],
  centerLabel = 'Total Equity',
  centerValue = '100%',
  highlightNote = null,
}) {
  const [hoveredId, setHoveredId] = useState(null);

  const radius = 84;
  const strokeWidth = 28;
  const circumference = 2 * Math.PI * radius;

  // Build SVG segments with crisp gap spacing
  const segments = shareholders.reduce((acc, item) => {
    const prevOffset = acc.length > 0 ? acc[acc.length - 1].endFraction : 0;
    const fraction = (Number(item.ownershipPct) || 0) / 100;
    const endFraction = prevOffset + fraction;
    acc.push({
      ...item,
      startFraction: prevOffset,
      endFraction,
      dashLength: Math.max(0, fraction * circumference - 3),
      dashOffset: -prevOffset * circumference,
    });
    return acc;
  }, []);

  const activeItem = segments.find((s) => s.id === hoveredId) || null;
  const totalPct = shareholders.reduce((sum, s) => sum + (Number(s.ownershipPct) || 0), 0);
  const totalShares = shareholders.reduce((sum, s) => sum + (Number(s.shares) || 0), 0);

  return (
    <div className="inv-ownership-grid">
      {/* Left: Interactive SVG Donut */}
      <div className="inv-donut-wrap">
        <div style={{ position: 'relative', width: '240px', height: '240px' }}>
          <svg
            viewBox="0 0 220 220"
            width="240"
            height="240"
            role="img"
            aria-label={title || 'Ownership Structure Donut Chart'}
            style={{ transform: 'rotate(-90deg)', overflow: 'visible' }}
          >
            {/* Subtle Track Ring */}
            <circle
              cx="110"
              cy="110"
              r={radius}
              fill="transparent"
              stroke="#EFE9DC"
              strokeWidth={strokeWidth}
            />
            {segments.map((seg) => {
              const isHovered = hoveredId === seg.id;
              return (
                <circle
                  key={seg.id}
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth={isHovered ? strokeWidth + 5 : strokeWidth}
                  strokeDasharray={`${seg.dashLength} ${circumference}`}
                  strokeDashoffset={seg.dashOffset}
                  strokeLinecap="butt"
                  style={{
                    cursor: 'pointer',
                    transition: 'stroke-width 0.2s ease, opacity 0.2s ease',
                    opacity: hoveredId && !isHovered ? 0.52 : 1,
                  }}
                  onMouseEnter={() => setHoveredId(seg.id)}
                  onMouseLeave={() => setHoveredId(null)}
                />
              );
            })}
          </svg>

          {/* Center Readout */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '28px',
              pointerEvents: 'none',
            }}
          >
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                letterSpacing: '0.09em',
                textTransform: 'uppercase',
                color: '#5F736B',
              }}
            >
              {activeItem ? activeItem.name : centerLabel}
            </span>
            <span
              className="inv-tabular"
              style={{
                fontFamily: "'Outfit', sans-serif",
                fontSize: '32px',
                fontWeight: 800,
                color: activeItem ? activeItem.color : '#064E3B',
                lineHeight: 1.1,
                marginTop: '4px',
              }}
            >
              {activeItem ? `${activeItem.ownershipPct}%` : centerValue}
            </span>
            <span style={{ fontSize: '11px', color: '#5F736B', marginTop: '4px' }}>
              {activeItem
                ? `${activeItem.shares.toLocaleString('en-NG')} illustrative shares`
                : 'Proposed / Indicative'}
            </span>
          </div>
        </div>

        {/* Interactive Legend Chips */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '8px',
            marginTop: '18px',
          }}
        >
          {segments.map((seg) => (
            <button
              key={seg.id}
              type="button"
              onMouseEnter={() => setHoveredId(seg.id)}
              onMouseLeave={() => setHoveredId(null)}
              onFocus={() => setHoveredId(seg.id)}
              onBlur={() => setHoveredId(null)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '6px 11px',
                borderRadius: '999px',
                border: `1px solid ${hoveredId === seg.id ? seg.color : '#E6E0D4'}`,
                background: hoveredId === seg.id ? '#FBF8F3' : '#FFFFFF',
                fontSize: '12px',
                fontWeight: 700,
                color: '#0F1D17',
                cursor: 'pointer',
              }}
            >
              <span
                style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '50%',
                  background: seg.color,
                  display: 'inline-block',
                }}
              />
              <span>{seg.name}</span>
              <span className="inv-tabular" style={{ color: '#064E3B' }}>
                {seg.ownershipPct}%
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Right: Structured Shareholder Table */}
      <div>
        {title && (
          <h3 style={{ fontSize: '21px', fontWeight: 800, margin: '0 0 6px', color: '#064E3B' }}>
            {title}
          </h3>
        )}
        {subtitle && (
          <p style={{ fontSize: '13.5px', color: '#5F736B', margin: '0 0 18px' }}>{subtitle}</p>
        )}

        <div className="inv-table-wrap">
          <table className="inv-table">
            <thead>
              <tr>
                <th>Shareholder</th>
                <th style={{ textAlign: 'right' }}>Illustrative Shares</th>
                <th style={{ textAlign: 'right' }}>Ownership</th>
              </tr>
            </thead>
            <tbody>
              {segments.map((seg) => (
                <tr
                  key={seg.id}
                  className={hoveredId === seg.id ? 'inv-row-highlight' : ''}
                  onMouseEnter={() => setHoveredId(seg.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{ cursor: 'pointer', transition: 'background 0.15s ease' }}
                >
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '3px',
                          background: seg.color,
                          flexShrink: 0,
                        }}
                      />
                      <div>
                        <div style={{ fontWeight: 700, color: '#0F1D17' }}>{seg.name}</div>
                        {seg.roleNote && (
                          <div style={{ fontSize: '11.5px', color: '#5F736B' }}>{seg.roleNote}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="inv-tabular" style={{ textAlign: 'right', fontWeight: 600, color: '#334840' }}>
                    {seg.shares.toLocaleString('en-NG')}
                  </td>
                  <td className="inv-tabular" style={{ textAlign: 'right', fontWeight: 800, color: '#064E3B' }}>
                    {seg.ownershipPct}%
                  </td>
                </tr>
              ))}
              <tr className="inv-row-total">
                <td>Total</td>
                <td className="inv-tabular" style={{ textAlign: 'right' }}>
                  {totalShares.toLocaleString('en-NG')}
                </td>
                <td className="inv-tabular" style={{ textAlign: 'right' }}>
                  {totalPct}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {highlightNote && (
          <div
            style={{
              marginTop: '16px',
              padding: '12px 14px',
              borderRadius: '12px',
              background: '#FAF4E4',
              border: '1px solid #E8D5A3',
              fontSize: '12.5px',
              color: '#6E5216',
              fontWeight: 600,
              lineHeight: 1.55,
            }}
          >
            {highlightNote}
          </div>
        )}
      </div>
    </div>
  );
}
