import React, { useState, useMemo } from 'react';
import { Search, RefreshCw, X, ShoppingBag, Store, Clock, TrendingUp, Activity, Mail, Phone, MapPin } from 'lucide-react';

function formatDateTime(val) {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString('en-NG', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(val);
  }
}

function formatMoney(amount) {
  const num = Number(amount) || 0;
  return `₦${Math.round(num).toLocaleString()}`;
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function computeOrderAmount(ord) {
  return Number(
    ord.totalAmount ??
      ord.total_amount ??
      ord.grandTotal ??
      ord.amount ??
      ord.total ??
      0
  ) || 0;
}

function computeOrderCommission(ord, businessRules = {}) {
  const explicit = Number(
    ord.platformCommission ??
      ord.platform_commission ??
      ord.getitCommission ??
      ord.getit_commission ??
      ord.commissionAmount ??
      0
  );
  if (explicit > 0) return explicit;
  const total = computeOrderAmount(ord);
  if (total <= 0) return 0;
  const threshold = Number(businessRules?.markupThresholdNaira ?? 50000);
  const lowPct = Number(businessRules?.markupBelowThresholdPct ?? 10) / 100;
  const highPct = Number(businessRules?.markupAboveThresholdPct ?? 7) / 100;
  const conciergePct = Number(businessRules?.conciergeFeePct ?? 5) / 100;
  const rate = (total >= threshold ? highPct : lowPct) + conciergePct;
  return Math.round(total * rate);
}

function getOrderTimestamp(ord) {
  return ord.created_at || ord.createdAt || ord.timestamp || ord.date || null;
}

export default function RegisteredDirectoryView({
  mode = 'shoppers', // 'shoppers' | 'merchants'
  users = [],
  stores = [],
  orders = [],
  activityLogs = [],
  businessRules = {},
  isLoading = false,
  onRefresh,
  brand = {},
}) {
  const isMerchants = mode === 'merchants';
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedRecord, setSelectedRecord] = useState(null);

  const enrichedRows = useMemo(() => {
    const safeUsers = Array.isArray(users) ? users : [];
    const safeStores = Array.isArray(stores) ? stores : [];
    const safeOrders = Array.isArray(orders) ? orders : [];
    const safeLogs = Array.isArray(activityLogs) ? activityLogs : [];

    const matchLogsForEntity = (identifiers = []) => {
      const cleanIds = identifiers
        .filter(Boolean)
        .map((v) => String(v).trim().toLowerCase())
        .filter((v) => v.length >= 3);
      const phoneTails = identifiers
        .map((v) => normalizePhone(v))
        .filter((p) => p.length >= 10);

      return safeLogs
        .filter((log) => {
          const ui = String(log.user_identifier || log.staffId || '').toLowerCase();
          const payloadStr =
            typeof log.payload === 'string'
              ? log.payload.toLowerCase()
              : JSON.stringify(log.payload || {}).toLowerCase();
          const hitText = cleanIds.some((id) => ui.includes(id) || payloadStr.includes(id));
          if (hitText) return true;
          return phoneTails.some((p) => ui.includes(p) || payloadStr.includes(p));
        })
        .sort((a, b) => new Date(b.created_at || b.timestamp || 0) - new Date(a.created_at || a.timestamp || 0));
    };

    if (!isMerchants) {
      // --- SHOPPERS / BUYERS ---
      const buyerMap = new Map();

      // 1. Authoritative signed-up shoppers from Supabase `users`
      safeUsers
        .filter((u) => String(u.role || 'buyer').toLowerCase() !== 'seller')
        .forEach((u) => {
          const key = (u.email || u.phone || u.id || '').toLowerCase();
          if (!key) return;
          buyerMap.set(key, {
            id: u.id || `usr-${key}`,
            fullName: u.full_name || u.fullName || 'Registered Shopper',
            email: u.email || '',
            phone: u.phone || '',
            address: u.address || '',
            role: 'buyer',
            signedUpAt: u.created_at || u.createdAt || null,
            lastSignInAt: u.last_login_at || u.lastLoginAt || u.updated_at || null,
            source: 'supabase_users',
          });
        });

      // 2. Also include any shopper found in orders who isn't in `users` yet
      safeOrders.forEach((ord) => {
        const email = String(ord.customerEmail || ord.customer_email || '').trim().toLowerCase();
        const phone = String(ord.customerPhone || ord.customer_phone || '').trim();
        const name = ord.customerName || ord.customer_name || '';
        const key = email || normalizePhone(phone) || name.toLowerCase();
        if (!key || key === 'not provided') return;
        const already = Array.from(buyerMap.values()).find(
          (b) =>
            (email && b.email && b.email.toLowerCase() === email) ||
            (normalizePhone(phone) && b.phone && normalizePhone(b.phone) === normalizePhone(phone))
        );
        if (!already) {
          buyerMap.set(key, {
            id: ord.userId || ord.user_id || `ord-buyer-${key.slice(0, 12)}`,
            fullName: name || 'GETIT Shopper',
            email,
            phone,
            address: ord.deliveryAddress || ord.delivery_address || '',
            role: 'buyer',
            signedUpAt: getOrderTimestamp(ord),
            lastSignInAt: getOrderTimestamp(ord),
            source: 'orders_ledger',
          });
        }
      });

      return Array.from(buyerMap.values())
        .map((buyer) => {
          const emailLower = String(buyer.email || '').toLowerCase();
          const phoneTail = normalizePhone(buyer.phone);
          const nameLower = String(buyer.fullName || '').toLowerCase();

          const userOrders = safeOrders
            .filter((ord) => {
              const oe = String(ord.customerEmail || ord.customer_email || '').toLowerCase();
              const op = normalizePhone(ord.customerPhone || ord.customer_phone || '');
              const on = String(ord.customerName || ord.customer_name || '').toLowerCase();
              if (emailLower && oe && oe === emailLower) return true;
              if (phoneTail && op && op === phoneTail) return true;
              if (nameLower && nameLower !== 'registered shopper' && on && on === nameLower) return true;
              return false;
            })
            .sort((a, b) => new Date(getOrderTimestamp(b) || 0) - new Date(getOrderTimestamp(a) || 0));

          const totalSpent = userOrders.reduce((sum, o) => sum + computeOrderAmount(o), 0);
          const totalCommission = userOrders.reduce((sum, o) => sum + computeOrderCommission(o, businessRules), 0);
          const firstOrderAt = userOrders.length > 0 ? getOrderTimestamp(userOrders[userOrders.length - 1]) : null;
          const lastOrderAt = userOrders.length > 0 ? getOrderTimestamp(userOrders[0]) : null;

          const logs = matchLogsForEntity([buyer.email, buyer.phone, buyer.id, buyer.fullName]);
          const signInLog = logs.find((l) =>
            /SIGNIN|LOGIN|OTP_VERIFIED|OTP_DISPATCHED/i.test(String(l.action || ''))
          );
          const lastSignInAt =
            signInLog?.created_at || buyer.lastSignInAt || lastOrderAt || buyer.signedUpAt || null;

          return {
            ...buyer,
            ordersList: userOrders,
            ordersCount: userOrders.length,
            totalAmount: totalSpent,
            totalCommission,
            avgOrderValue: userOrders.length > 0 ? Math.round(totalSpent / userOrders.length) : 0,
            firstOrderAt,
            lastOrderAt,
            lastSignInAt,
            activityLogs: logs,
          };
        })
        .sort((a, b) => new Date(b.signedUpAt || b.lastOrderAt || 0) - new Date(a.signedUpAt || a.lastOrderAt || 0));
    }

    // --- MERCHANTS / STORE OWNERS ---
    const merchantMap = new Map();

    // 1. Authoritative seller accounts from Supabase `users`
    safeUsers
      .filter((u) => String(u.role || '').toLowerCase() === 'seller')
      .forEach((u) => {
        const key = (u.store_id || u.storeId || u.email || u.id || '').toLowerCase();
        const linkedStore = safeStores.find(
          (s) =>
            (u.store_id && String(s.id) === String(u.store_id)) ||
            (u.business_name && s.name && s.name.toLowerCase() === u.business_name.toLowerCase())
        );
        merchantMap.set(key, {
          id: u.id || `mch-${key}`,
          storeId: u.store_id || u.storeId || linkedStore?.id || null,
          storeName: u.business_name || u.businessName || linkedStore?.name || `${u.full_name || 'Partner'} Store`,
          fullName: u.full_name || u.fullName || linkedStore?.ownerName || 'Merchant Owner',
          email: u.email || linkedStore?.email || '',
          phone: u.phone || linkedStore?.phone || '',
          address: u.address || linkedStore?.address || linkedStore?.district || '',
          category: linkedStore?.categoryLabel || linkedStore?.category || 'Verified Merchant',
          productsCount: Array.isArray(linkedStore?.products) ? linkedStore.products.length : 0,
          agentName: linkedStore?.agentName || null,
          signedUpAt: u.created_at || u.createdAt || linkedStore?.created_at || null,
          lastSignInAt: u.last_login_at || u.updated_at || null,
          isOpen: linkedStore?.isOpen ?? linkedStore?.is_open ?? true,
          source: 'supabase_users',
        });
      });

    // 2. Also include stores from `unifiedStores` not yet linked to a `users` row
    safeStores.forEach((st) => {
      const already = Array.from(merchantMap.values()).find(
        (m) =>
          (st.id && m.storeId && String(m.storeId) === String(st.id)) ||
          (st.name && m.storeName && m.storeName.toLowerCase() === st.name.toLowerCase())
      );
      if (!already) {
        const key = String(st.id || st.name || Math.random()).toLowerCase();
        merchantMap.set(key, {
          id: st.id || `store-${key}`,
          storeId: st.id || null,
          storeName: st.name || 'GETIT Partner Store',
          fullName: st.ownerName || st.merchantName || st.name || 'Store Owner',
          email: st.email || '',
          phone: st.phone || '',
          address: st.address || st.district || 'Abuja FCT',
          category: st.categoryLabel || st.category || 'Verified Store',
          productsCount: Array.isArray(st.products) ? st.products.length : 0,
          agentName: st.agentName || null,
          signedUpAt: st.created_at || st.createdAt || st.onboardedAt || null,
          lastSignInAt: st.updated_at || null,
          isOpen: st.isOpen ?? st.is_open ?? true,
          source: 'stores_directory',
        });
      }
    });

    return Array.from(merchantMap.values())
      .map((mch) => {
        const storeNameLower = String(mch.storeName || '').toLowerCase();
        const storeIdStr = String(mch.storeId || '');

        const mchOrders = safeOrders
          .filter((ord) => {
            const ordStoreId = String(ord.storeId || ord.store_id || '');
            const ordStoreName = String(ord.storeName || ord.store_name || ord.vendorName || '').toLowerCase();
            if (storeIdStr && ordStoreId && ordStoreId === storeIdStr) return true;
            if (storeNameLower && ordStoreName && ordStoreName === storeNameLower) return true;
            if (Array.isArray(ord.stops)) {
              return ord.stops.some(
                (st) =>
                  (storeIdStr && String(st.storeId || '') === storeIdStr) ||
                  (storeNameLower && String(st.storeName || '').toLowerCase() === storeNameLower)
              );
            }
            return false;
          })
          .sort((a, b) => new Date(getOrderTimestamp(b) || 0) - new Date(getOrderTimestamp(a) || 0));

        const totalSales = mchOrders.reduce((sum, o) => sum + computeOrderAmount(o), 0);
        const totalCommission = mchOrders.reduce((sum, o) => sum + computeOrderCommission(o, businessRules), 0);
        const firstOrderAt = mchOrders.length > 0 ? getOrderTimestamp(mchOrders[mchOrders.length - 1]) : null;
        const lastOrderAt = mchOrders.length > 0 ? getOrderTimestamp(mchOrders[0]) : null;

        const logs = matchLogsForEntity([mch.email, mch.phone, mch.id, mch.storeId, mch.storeName, mch.fullName]);
        const signInLog = logs.find((l) =>
          /SIGNIN|LOGIN|OTP_VERIFIED|MERCHANT|ORDER_ACCEPT/i.test(String(l.action || ''))
        );
        const lastSignInAt = signInLog?.created_at || mch.lastSignInAt || lastOrderAt || mch.signedUpAt || null;

        return {
          ...mch,
          ordersList: mchOrders,
          ordersCount: mchOrders.length,
          totalAmount: totalSales,
          totalCommission,
          avgOrderValue: mchOrders.length > 0 ? Math.round(totalSales / mchOrders.length) : 0,
          firstOrderAt,
          lastOrderAt,
          lastSignInAt,
          activityLogs: logs,
        };
      })
      .sort((a, b) => b.ordersCount - a.ordersCount || new Date(b.signedUpAt || 0) - new Date(a.signedUpAt || 0));
  }, [isMerchants, users, stores, orders, activityLogs, businessRules]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows.filter((row) => {
      if (statusFilter === 'WITH_ORDERS' && row.ordersCount === 0) return false;
      if (statusFilter === 'NO_ORDERS' && row.ordersCount > 0) return false;
      if (!q) return true;
      const haystack = [
        row.fullName,
        row.storeName,
        row.email,
        row.phone,
        row.address,
        row.category,
        row.id,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [enrichedRows, searchQuery, statusFilter]);

  const summary = useMemo(() => {
    const total = enrichedRows.length;
    const activeWithOrders = enrichedRows.filter((r) => r.ordersCount > 0).length;
    const totalVolume = enrichedRows.reduce((s, r) => s + r.totalAmount, 0);
    const totalCommission = enrichedRows.reduce((s, r) => s + r.totalCommission, 0);
    return { total, activeWithOrders, totalVolume, totalCommission };
  }, [enrichedRows]);

  const cardStyle = {
    background: brand.cardBg || '#FFFFFF',
    borderRadius: '16px',
    padding: '20px 22px',
    border: `1px solid ${brand.cardBorder || '#E2E8F0'}`,
    boxShadow: brand.cardShadow || '0 4px 18px rgba(15, 23, 42, 0.04)',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Executive Header Banner */}
      <div
        style={{
          ...cardStyle,
          background: isMerchants
            ? 'linear-gradient(135deg, #064E3B 0%, #0F766E 100%)'
            : 'linear-gradient(135deg, #1E1B4B 0%, #3730A3 100%)',
          color: '#FFFFFF',
          border: 'none',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '26px' }}>{isMerchants ? '🏪' : '🛍️'}</span>
            <h2 style={{ fontSize: '20px', fontWeight: 900, margin: 0, color: '#FFFFFF' }}>
              {isMerchants ? 'Registered Merchants & Stores Directory' : 'Registered Shoppers & Users Directory'}
            </h2>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: '999px',
                background: 'rgba(255,255,255,0.18)',
                color: '#FFFFFF',
              }}
            >
              LIVE SUPABASE DATA
            </span>
          </div>
          <p style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.85)', margin: '6px 0 0', maxWidth: '760px', lineHeight: 1.5 }}>
            {isMerchants
              ? 'Every signed-up merchant and store partner on GETIT. Tap any merchant row to inspect their sign-up timestamp, last login, first & last order, total sales volume, GETIT commissions earned, and full app activity trail.'
              : 'Every shopper who has signed up on the GETIT app. Tap any shopper row to view their sign-up date & time, last login, first & last order, total amount spent, total GETIT commissions generated, and full app activity.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRefresh && onRefresh()}
          disabled={isLoading}
          style={{
            padding: '10px 16px',
            borderRadius: '10px',
            background: '#FFFFFF',
            color: isMerchants ? '#064E3B' : '#1E1B4B',
            border: 'none',
            fontSize: '12px',
            fontWeight: 900,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <RefreshCw size={14} />
          <span>{isLoading ? 'Syncing...' : 'Refresh Live Data'}</span>
        </button>
      </div>

      {/* 4 Summary KPI Tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '14px' }}>
        <div style={{ ...cardStyle, padding: '16px 18px', borderLeft: `4px solid ${isMerchants ? '#0F766E' : '#4338CA'}` }}>
          <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
            {isMerchants ? 'Total Merchants' : 'Total Registered Shoppers'}
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: brand.textHeading || '#0F172A', marginTop: '4px' }}>
            {summary.total}
          </div>
        </div>

        <div style={{ ...cardStyle, padding: '16px 18px', borderLeft: '4px solid #10B981' }}>
          <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
            Active With Orders
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#047857', marginTop: '4px' }}>
            {summary.activeWithOrders}
          </div>
        </div>

        <div style={{ ...cardStyle, padding: '16px 18px', borderLeft: '4px solid #F59E0B' }}>
          <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
            {isMerchants ? 'Total Merchant Sales' : 'Total Shopper Spend'}
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: brand.textHeading || '#0F172A', marginTop: '4px' }}>
            {formatMoney(summary.totalVolume)}
          </div>
        </div>

        <div style={{ ...cardStyle, padding: '16px 18px', borderLeft: '4px solid #059669' }}>
          <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
            Total GETIT Commissions
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#15803D', marginTop: '4px' }}>
            {formatMoney(summary.totalCommission)}
          </div>
        </div>
      </div>

      {/* Search Bar & Directory Table */}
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
              {isMerchants ? `All Merchants (${filteredRows.length})` : `All Registered Shoppers (${filteredRows.length})`}
            </h3>
            <p style={{ fontSize: '12px', color: '#64748B', margin: '2px 0 0' }}>
              Tap any row to open complete profile, sign-up & login history, orders, spend, and commissions
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isMerchants ? 'Search store, owner, email, phone...' : 'Search name, email, phone, address...'}
                style={{
                  padding: '8px 12px 8px 34px',
                  borderRadius: '8px',
                  border: `1.5px solid ${brand.cardBorder || '#CBD5E1'}`,
                  fontSize: '12px',
                  outline: 'none',
                  width: '260px',
                }}
              />
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: '#64748B' }} />
            </div>

            <div style={{ display: 'inline-flex', gap: '6px' }}>
              {[
                { key: 'ALL', label: 'All' },
                { key: 'WITH_ORDERS', label: 'With Orders' },
                { key: 'NO_ORDERS', label: '0 Orders' },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  style={{
                    padding: '7px 11px',
                    borderRadius: '8px',
                    border: statusFilter === pill.key ? 'none' : '1px solid #CBD5E1',
                    background: statusFilter === pill.key ? '#0F172A' : '#FFFFFF',
                    color: statusFilter === pill.key ? '#FFFFFF' : '#334155',
                    fontSize: '11.5px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div
            style={{
              padding: '44px 20px',
              textAlign: 'center',
              background: '#F8FAFC',
              borderRadius: '12px',
              border: '1.5px dashed #CBD5E1',
            }}
          >
            <div style={{ fontSize: '34px', marginBottom: '8px' }}>{isMerchants ? '🏪' : '🛍️'}</div>
            <div style={{ fontSize: '15px', fontWeight: 800, color: '#334155' }}>
              {isLoading
                ? 'Loading live records from Supabase...'
                : `No ${isMerchants ? 'Merchants' : 'Shoppers'} Found`}
            </div>
            <p style={{ fontSize: '12.5px', color: '#64748B', margin: '6px auto 0', maxWidth: '460px' }}>
              {searchQuery
                ? 'Try clearing your search query or switching the filter above.'
                : `New ${isMerchants ? 'merchants' : 'shoppers'} who sign up on the GETIT mobile app will appear here automatically.`}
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
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>
                    {isMerchants ? 'Merchant Store & Owner' : 'Shopper Name & ID'}
                  </th>
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Email & Phone</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Signed Up</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Last Signed In</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800, textAlign: 'center' }}>Orders</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800, textAlign: 'right' }}>
                    {isMerchants ? 'Total Sales' : 'Amount Spent'}
                  </th>
                  <th style={{ padding: '11px 10px', fontWeight: 800, textAlign: 'right' }}>GETIT Commission</th>
                  <th style={{ padding: '11px 10px', fontWeight: 800 }}>Last Ordered</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedRecord(row)}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#F0FDFA')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    style={{
                      borderBottom: `1px solid ${brand.cardBorderSubtle || '#F1F5F9'}`,
                      cursor: 'pointer',
                      transition: 'background 0.14s ease',
                    }}
                    title="Tap to view complete details, order history, and app activity"
                  >
                    <td style={{ padding: '12px 10px' }}>
                      <div style={{ fontWeight: 900, color: '#0F172A', fontSize: '13px' }}>
                        {isMerchants ? row.storeName : row.fullName}
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                        {isMerchants ? `Owner: ${row.fullName} • ${row.category}` : row.id}
                      </div>
                    </td>

                    <td style={{ padding: '12px 10px' }}>
                      <div style={{ fontWeight: 700, color: '#1E293B' }}>{row.email || '—'}</div>
                      <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>{row.phone || '—'}</div>
                    </td>

                    <td style={{ padding: '12px 10px', color: '#334155', fontWeight: 600 }}>
                      {formatDateTime(row.signedUpAt)}
                    </td>

                    <td style={{ padding: '12px 10px', color: '#334155', fontWeight: 600 }}>
                      {formatDateTime(row.lastSignInAt)}
                    </td>

                    <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 900,
                          padding: '3px 9px',
                          borderRadius: '999px',
                          background: row.ordersCount > 0 ? '#DCFCE7' : '#F1F5F9',
                          color: row.ordersCount > 0 ? '#15803D' : '#64748B',
                        }}
                      >
                        {row.ordersCount}
                      </span>
                    </td>

                    <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 900, color: '#0F172A' }}>
                      {formatMoney(row.totalAmount)}
                    </td>

                    <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: 900, color: '#15803D' }}>
                      {formatMoney(row.totalCommission)}
                    </td>

                    <td style={{ padding: '12px 10px', color: '#475569', fontSize: '11.5px', fontWeight: 600 }}>
                      {formatDateTime(row.lastOrderAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 360° Full Shopper / Merchant Intelligence Modal */}
      {selectedRecord && (
        <div
          onClick={() => setSelectedRecord(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.68)',
            backdropFilter: 'blur(4px)',
            zIndex: 10050,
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
              boxShadow: '0 25px 70px rgba(0,0,0,0.32)',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', borderBottom: '1.5px solid #E2E8F0', paddingBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '20px' }}>{isMerchants ? '🏪' : '🛍️'}</span>
                  <h3 style={{ fontSize: '19px', fontWeight: 900, margin: 0, color: '#0F172A' }}>
                    {isMerchants ? selectedRecord.storeName : selectedRecord.fullName}
                  </h3>
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      padding: '2px 9px',
                      borderRadius: '999px',
                      background: isMerchants ? '#CCFBF1' : '#EEF2FF',
                      color: isMerchants ? '#0F766E' : '#4338CA',
                    }}
                  >
                    {isMerchants ? 'REGISTERED MERCHANT' : 'REGISTERED SHOPPER'}
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '6px', fontSize: '12px', color: '#475569' }}>
                  {isMerchants && <span>👤 Owner: <strong>{selectedRecord.fullName}</strong></span>}
                  <span>📧 <strong>{selectedRecord.email || '—'}</strong></span>
                  <span>📞 <strong>{selectedRecord.phone || '—'}</strong></span>
                  {selectedRecord.address && <span>📍 <strong>{selectedRecord.address}</strong></span>}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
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

            {/* 4 Key Timestamps */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '10px' }}>
              {[
                { label: 'DATE & TIME OF SIGN UP', value: formatDateTime(selectedRecord.signedUpAt), icon: '📅' },
                { label: 'LAST SIGNED IN', value: formatDateTime(selectedRecord.lastSignInAt), icon: '🔐' },
                { label: 'FIRST ORDER', value: formatDateTime(selectedRecord.firstOrderAt), icon: '🥇' },
                { label: 'LAST ORDERED', value: formatDateTime(selectedRecord.lastOrderAt), icon: '⚡' },
              ].map((item) => (
                <div
                  key={item.label}
                  style={{
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: '12px',
                    padding: '10px 12px',
                  }}
                >
                  <div style={{ fontSize: '10px', fontWeight: 800, color: '#64748B' }}>
                    {item.icon} {item.label}
                  </div>
                  <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0F172A', marginTop: '4px' }}>
                    {item.value}
                  </div>
                </div>
              ))}
            </div>

            {/* 4 Financial & Performance KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '10px' }}>
              <div style={{ background: '#EEF2FF', border: '1px solid #C7D2FE', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#4338CA' }}>TOTAL ORDERS</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#1E1B4B', marginTop: '3px' }}>
                  {selectedRecord.ordersCount}
                </div>
              </div>

              <div style={{ background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#92400E' }}>
                  {isMerchants ? 'TOTAL SALES VOLUME' : 'TOTAL AMOUNT SPENT'}
                </div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#78350F', marginTop: '3px' }}>
                  {formatMoney(selectedRecord.totalAmount)}
                </div>
              </div>

              <div style={{ background: '#DCFCE7', border: '1px solid #86EFAC', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#15803D' }}>TOTAL GETIT COMMISSIONS</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#14532D', marginTop: '3px' }}>
                  {formatMoney(selectedRecord.totalCommission)}
                </div>
              </div>

              <div style={{ background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#0F766E' }}>AVG ORDER VALUE</div>
                <div style={{ fontSize: '20px', fontWeight: 900, color: '#134E4A', marginTop: '3px' }}>
                  {formatMoney(selectedRecord.avgOrderValue)}
                </div>
              </div>
            </div>

            {/* Complete Orders History */}
            <div>
              <h4 style={{ fontSize: '13.5px', fontWeight: 900, color: '#0F172A', margin: '0 0 8px' }}>
                📦 Order History ({selectedRecord.ordersList.length})
              </h4>
              {selectedRecord.ordersList.length === 0 ? (
                <div style={{ padding: '18px', textAlign: 'center', background: '#F8FAFC', borderRadius: '10px', border: '1px dashed #CBD5E1', fontSize: '12px', color: '#64748B' }}>
                  No orders recorded yet for this {isMerchants ? 'merchant' : 'shopper'}.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
                  {selectedRecord.ordersList.map((ord, idx) => (
                    <div
                      key={ord.id || idx}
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
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#0F172A' }}>
                          #{ord.id} • {isMerchants ? (ord.customerName || ord.customer_name || 'Shopper') : (ord.storeName || ord.store_name || ord.vendorName || 'GETIT Store')}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                          {formatDateTime(getOrderTimestamp(ord))}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '13px', fontWeight: 900, color: '#0F172A' }}>
                          {formatMoney(computeOrderAmount(ord))}
                        </div>
                        <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#15803D' }}>
                          Comm: {formatMoney(computeOrderCommission(ord, businessRules))} • {ord.status || 'ACTIVE'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live App Activity Timeline */}
            <div>
              <h4 style={{ fontSize: '13.5px', fontWeight: 900, color: '#0F172A', margin: '0 0 8px' }}>
                📜 App Activity Trail ({selectedRecord.activityLogs.length})
              </h4>
              {selectedRecord.activityLogs.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', background: '#F8FAFC', borderRadius: '10px', border: '1px dashed #CBD5E1', fontSize: '12px', color: '#64748B' }}>
                  No app activity logs recorded yet. Sign-ins, OTP requests, and order actions appear here automatically.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '190px', overflowY: 'auto' }}>
                  {selectedRecord.activityLogs.slice(0, 25).map((log, i) => (
                    <div
                      key={log.id || i}
                      style={{
                        padding: '8px 12px',
                        borderRadius: '8px',
                        background: '#FFFBEB',
                        border: '1px solid #FDE68A',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '6px',
                        fontSize: '11.5px',
                      }}
                    >
                      <span style={{ fontWeight: 800, color: '#78350F' }}>
                        • {log.action || 'ACTIVITY'}
                      </span>
                      <span style={{ color: '#92400E', fontSize: '11px' }}>
                        {formatDateTime(log.created_at || log.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
