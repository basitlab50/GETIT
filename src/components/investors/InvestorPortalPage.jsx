import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  Globe,
  Layers,
  Mail,
  MapPin,
  Menu,
  Package,
  Pill,
  Scale,
  Shield,
  ShoppingBasket,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  Users,
  X,
  Apple,
  Beef,
  Award,
  FileText,
} from 'lucide-react';
import './InvestorPortal.css';
import OwnershipDonutChart from './OwnershipDonutChart';
import InvestmentCalculator from './InvestmentCalculator';
import InvestorEnquiryForm from './InvestorEnquiryForm';
import InvestorFaqAccordion from './InvestorFaqAccordion';
import {
  INVESTOR_CONSTANTS,
  EXISTING_SHAREHOLDERS,
  POST_SALE_SHAREHOLDERS,
} from '../../services/investorService';

const PLATFORM_CATEGORIES = [
  {
    icon: ShoppingBasket,
    title: 'Groceries & Provisions',
    desc: 'Everyday pantry staples, household essentials, beverages, and packaged goods sourced from nearby verified retailers.',
  },
  {
    icon: Store,
    title: 'Supermarkets & General Retail',
    desc: 'Multi-aisle supermarkets and neighbourhood marts brought online with real-time pricing and structured fulfilment.',
  },
  {
    icon: Beef,
    title: 'Meat & Cold Stores',
    desc: 'Temperature-conscious protein, poultry, seafood, and frozen food suppliers fulfilling rapid local household demand.',
  },
  {
    icon: Apple,
    title: 'Fruits & Vegetables',
    desc: 'Fresh produce markets and farm-to-home greengrocers packaged carefully for doorstep convenience.',
  },
  {
    icon: Package,
    title: 'Specialist Retail',
    desc: 'Curated local specialty merchants spanning baby care, personal care, beverages, bakery, and home supplies.',
  },
  {
    icon: Pill,
    title: 'Pharmacies & Healthcare-Related Services',
    desc: 'Licensed pharmacies and structured tele-pharmacy workflows enabling convenient access to healthcare essentials.',
  },
];

const PLATFORM_ENVIRONMENTS = [
  {
    badge: 'Consumer Layer',
    title: 'Shopper Portal',
    desc: 'Mobile-first marketplace experience for neighbourhood discovery, live inventory search, multi-store basket checkout, and real-time order tracking.',
  },
  {
    badge: 'Supply Layer',
    title: 'Merchant Hub',
    desc: 'Dedicated merchant operating portal for live order acceptance, catalog management, stock availability handling, and settlement visibility.',
  },
  {
    badge: 'Healthcare Layer',
    title: 'Tele-Pharmacy / Prescription Hub',
    desc: 'Structured prescription intake, pharmacist review, and discreet fulfilment workflow connecting patients with nearby licensed pharmacies.',
  },
  {
    badge: 'Governance Layer',
    title: 'Administration & Operations Console',
    desc: 'Centralized oversight console for territory rollout, merchant verification, compliance monitoring, dispute resolution, and operational analytics.',
  },
];

const DEVELOPMENT_PILLARS = [
  'Frontend and backend engineering',
  'Full-stack software development',
  'Software subscriptions and plugins',
  'APIs and third-party integrations',
  'Technical infrastructure',
  'Developers and other personnel',
  'Office facilities and operational expenses',
  'Testing and technical improvements',
];

const PLANNED_LAUNCH_CITIES = ['Abuja', 'Lagos', 'Port Harcourt', 'Ibadan'];

/**
 * Dedicated Standalone Full-Page GETIT Investor Presentation (/investors)
 * Zero internal admin data exposed; optional "Return to Admin" link shown ONLY
 * when an authorised HQ admin session is active in sessionStorage.
 */
export default function InvestorPortalPage({ onNavigateHome }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [enquiryPrefillAmount, setEnquiryPrefillAmount] = useState(null);
  const [hasAuthorisedAdminSession, setHasAuthorisedAdminSession] = useState(false);

  // Set page-specific metadata cleanly on mount and restore on unmount
  useEffect(() => {
    const prevTitle = document.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc ? metaDesc.getAttribute('content') : null;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    const prevTheme = metaTheme ? metaTheme.getAttribute('content') : null;

    document.title = 'GETIT Investment Opportunity • ₦3 Billion Indicative Valuation';
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        'GETIT Investment Opportunity — An Idea Backed by Belief. Built Through Investment. Developed for Scale. Indicative ₦3 billion valuation with 10% proposed secondary equity opportunity.'
      );
    }
    if (metaTheme) {
      metaTheme.setAttribute('content', '#064E3B');
    }

    // Check if current browser session has an authorised admin login (never exposes any admin data!)
    try {
      const isAuth = sessionStorage.getItem('getit_admin_session_auth') === '1';
      const activeId = String(localStorage.getItem('getit_cms_lux_active_staff_v4') || '').replace(/"/g, '').toUpperCase();
      setHasAuthorisedAdminSession(Boolean(isAuth || (activeId === 'GET-001' && ['localhost', '127.0.0.1'].includes(window.location.hostname))));
    } catch {
      setHasAuthorisedAdminSession(false);
    }

    window.scrollTo({ top: 0, behavior: 'instant' });

    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc !== null) metaDesc.setAttribute('content', prevDesc);
      if (metaTheme && prevTheme !== null) metaTheme.setAttribute('content', prevTheme);
    };
  }, []);

  const scrollToSection = (sectionId) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleEnquireWithAmount = (amount) => {
    setEnquiryPrefillAmount(amount);
    scrollToSection('contact');
  };

  const navItems = [
    { id: 'journey', label: 'Journey' },
    { id: 'about', label: 'About GETIT' },
    { id: 'opportunity', label: 'Opportunity' },
    { id: 'calculator', label: 'Calculator' },
    { id: 'ownership', label: 'Ownership' },
    { id: 'faqs', label: 'FAQs' },
  ];

  return (
    <div className="inv-root">
      {/* =================================================================== */}
      {/* STICKY CORPORATE NAVIGATION BAR                                     */}
      {/* =================================================================== */}
      <header className="inv-nav">
        <div className="inv-nav-inner">
          <a
            href="#top"
            className="inv-brand"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <div className="inv-brand-logo-wrap">
              <img
                src="/getit-logo-transparent.png"
                alt="GETIT Official Logo"
                width="34"
                height="34"
                loading="eager"
              />
            </div>
            <div>
              <div className="inv-brand-name">GETIT</div>
              <div className="inv-brand-tag">Investor Relations</div>
            </div>
          </a>

          <nav className="inv-nav-links" aria-label="Investor portal sections">
            {navItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="inv-nav-link"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.id);
                }}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="inv-nav-actions">
            {hasAuthorisedAdminSession && onNavigateHome && (
              <button
                type="button"
                className="inv-btn-outline"
                onClick={onNavigateHome}
                style={{ padding: '9px 14px', fontSize: '12.5px' }}
                title="Return to GETIT Executive Admin Dashboard"
              >
                <ArrowLeft size={14} />
                <span>Admin Console</span>
              </button>
            )}
            <a
              href="#contact"
              className="inv-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('contact');
              }}
            >
              <span>Submit Enquiry</span>
              <ArrowRight size={15} />
            </a>
            <button
              type="button"
              className="inv-mobile-menu-btn"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <div className={`inv-mobile-drawer ${mobileMenuOpen ? 'open' : ''}`}>
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="inv-nav-link"
              style={{ padding: '8px 4px', borderBottom: '1px solid #F0EAE0' }}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection(item.id);
              }}
            >
              {item.label}
            </a>
          ))}
          <a
            href="#contact"
            className="inv-btn-primary"
            style={{ marginTop: '6px' }}
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('contact');
            }}
          >
            Submit Investment Enquiry
          </a>
        </div>
      </header>

      {/* =================================================================== */}
      {/* SECTION 3: INVESTOR LANDING HERO                                    */}
      {/* =================================================================== */}
      <section id="top" className="inv-hero">
        <div className="inv-container inv-fade-up">
          <div className="inv-hero-grid">
            <div>
              <div className="inv-hero-kicker">
                <Sparkles size={14} />
                <span>GETIT INVESTMENT OPPORTUNITY</span>
              </div>
              <h1 className="inv-hero-title">
                An Idea Backed by Belief. <span>Built Through Investment.</span> Developed for Scale.
              </h1>
              <p className="inv-hero-desc">
                GETIT is building a scalable, multi-category digital marketplace connecting consumers with nearby merchants, retailers and essential service providers through one convenient platform.
              </p>
              <div className="inv-hero-cta-row">
                <a
                  href="#calculator"
                  className="inv-btn-gold"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('calculator');
                  }}
                >
                  <span>Explore Equity Calculator</span>
                  <ArrowRight size={16} />
                </a>
                <a
                  href="#contact"
                  className="inv-btn-outline inv-btn-outline-light"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('contact');
                  }}
                >
                  <span>Register Investment Interest</span>
                </a>
              </div>
            </div>

            {/* Institutional Briefing Snapshot Card */}
            <div className="inv-hero-side-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '14px',
                    background: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src="/getit-logo-cream.jpg"
                    alt="GETIT Brand Emblem"
                    width="48"
                    height="48"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    loading="eager"
                  />
                </div>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.12em', color: '#F3D992', textTransform: 'uppercase' }}>
                    Proposed Secondary Share Sale
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: '#FFFFFF' }}>
                    Private Selected-Investor Briefing
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '11px', fontSize: '13.5px', color: 'rgba(255,255,255,0.88)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                  <span style={{ color: 'rgba(255,255,255,0.72)' }}>Transaction Structure</span>
                  <strong>Founder Secondary Sale</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                  <span style={{ color: 'rgba(255,255,255,0.72)' }}>Development Track Record</span>
                  <strong>~18 Months Executed</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                  <span style={{ color: 'rgba(255,255,255,0.72)' }}>Prior Early Backing</span>
                  <strong className="inv-tabular">US$80,000</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'rgba(255,255,255,0.72)' }}>Illustrative Total Shares</span>
                  <strong className="inv-tabular">10,000,000 Shares</strong>
                </div>
              </div>

              <div
                style={{
                  marginTop: '16px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(200, 162, 74, 0.14)',
                  border: '1px solid rgba(243, 217, 146, 0.3)',
                  fontSize: '11.5px',
                  color: '#F6DF9F',
                  lineHeight: 1.5,
                }}
              >
                All valuations, share prices, and allocations shown on this presentation are <strong>PROPOSED / INDICATIVE</strong> and subject to verification, due diligence, and legal documentation.
              </div>
            </div>
          </div>

          {/* 4 Prominent Proposed / Indicative KPI Cards */}
          <div className="inv-hero-kpi-grid">
            <div className="inv-hero-kpi-card">
              <span className="inv-kpi-tag">PROPOSED / INDICATIVE</span>
              <div className="inv-kpi-label">Proposed Company Valuation</div>
              <div className="inv-kpi-value inv-tabular">₦3,000,000,000</div>
              <div className="inv-kpi-sub">₦3 Billion indicative valuation</div>
            </div>

            <div className="inv-hero-kpi-card">
              <span className="inv-kpi-tag">PROPOSED / INDICATIVE</span>
              <div className="inv-kpi-label">Equity Available</div>
              <div className="inv-kpi-value inv-tabular">10%</div>
              <div className="inv-kpi-sub">1,000,000 illustrative shares</div>
            </div>

            <div className="inv-hero-kpi-card">
              <span className="inv-kpi-tag">PROPOSED / INDICATIVE</span>
              <div className="inv-kpi-label">Total Investment Opportunity</div>
              <div className="inv-kpi-value inv-tabular">₦300,000,000</div>
              <div className="inv-kpi-sub">₦30M per 1% ownership</div>
            </div>

            <div className="inv-hero-kpi-card">
              <span className="inv-kpi-tag">PROPOSED / INDICATIVE</span>
              <div className="inv-kpi-label">Indicative Price Per Share</div>
              <div className="inv-kpi-value inv-tabular">₦300</div>
              <div className="inv-kpi-sub">Based on 10,000,000 shares</div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 4: OUR INVESTMENT JOURNEY (4-STAGE TIMELINE)                */}
      {/* =================================================================== */}
      <section id="journey" className="inv-section">
        <div className="inv-container">
          <span className="inv-eyebrow">
            <Compass size={13} />
            <span>Our Investment Journey</span>
          </span>
          <h2 className="inv-section-title">
            From Early Belief to a Developed Marketplace Platform
          </h2>
          <p className="inv-section-lead">
            GETIT began with a clear vision to connect consumers with nearby merchants, retailers, and essential service providers. Approximately 18 months of early investor conviction, capital commitment, and technical execution have brought the platform to commercial launch readiness.
          </p>

          <div className="inv-timeline">
            {/* Stage 1 */}
            <article className="inv-stage-card">
              <div className="inv-stage-header">
                <span className="inv-stage-badge">Stage 01 • Foundation</span>
                <span className="inv-stage-pill inv-tabular">US$30,000 • 15% Equity</span>
              </div>
              <h3>The Original Idea and First Investor</h3>
              <p>
                <strong>Dr. Joeseph Asamoah</strong> was the first investor to believe in GETIT when the project was still only an idea, before a functioning technology platform existed.
              </p>
              <p>
                She invested <strong>US$30,000</strong> at the earliest stage, taking significant early-stage risk to support bringing the concept to life. In recognition of this early investment and her commitment, she received <strong>15% equity in GETIT</strong> under the original ownership arrangement.
              </p>
              <div
                style={{
                  marginTop: 'auto',
                  padding: '10px 13px',
                  borderRadius: '10px',
                  background: '#FBF8F3',
                  border: '1px solid #E6E0D4',
                  fontSize: '12.5px',
                  color: '#334840',
                  fontWeight: 600,
                }}
              >
                Additional Role: Holds a separate contractual responsibility to support GETIT&apos;s marketing activities.
              </div>
            </article>

            {/* Stage 2 */}
            <article className="inv-stage-card">
              <div className="inv-stage-header">
                <span className="inv-stage-badge">Stage 02 • Growth Capital</span>
                <span className="inv-stage-pill inv-tabular">US$50,000 • 10% Equity</span>
              </div>
              <h3>The Second Investor and Continued Development</h3>
              <p>
                As engineering and platform architecture progressed, GETIT required additional financial resources to continue building and move steadily towards completion.
              </p>
              <p>
                <strong>Mr Jeremiah Dogbe</strong> subsequently invested <strong>US$50,000</strong> to support ongoing technical development, software infrastructure, APIs, plugins, personnel, and operational requirements. In recognition of her investment, she received <strong>10% equity in GETIT</strong>.
              </p>
              <div
                style={{
                  marginTop: 'auto',
                  padding: '10px 13px',
                  borderRadius: '10px',
                  background: '#ECF7F2',
                  border: '1px solid rgba(6, 78, 59, 0.16)',
                  fontSize: '12.5px',
                  color: '#064E3B',
                  fontWeight: 700,
                }}
              >
                Combined Early Investor Funding: US$80,000 supporting platform creation and operational foundation.
              </div>
            </article>

            {/* Stage 3 */}
            <article className="inv-stage-card">
              <div className="inv-stage-header">
                <span className="inv-stage-badge">Stage 03 • Execution</span>
                <span className="inv-stage-pill">~18 Months Build</span>
              </div>
              <h3>Development and Execution</h3>
              <p>
                Over approximately <strong>18 months</strong> of planning, engineering, and execution, GETIT invested significantly to transition from concept to a developed digital marketplace. The application alone involved estimated development expenditure exceeding <strong>US$40,000–US$50,000</strong>, financed alongside operational costs through the combined <strong>US$80,000</strong> historical investment.
              </p>
              <div className="inv-bullet-grid">
                {DEVELOPMENT_PILLARS.map((item) => (
                  <div key={item} className="inv-bullet-item">
                    <CheckCircle2 size={15} color="#056B4B" style={{ flexShrink: 0, marginTop: '3px' }} />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </article>

            {/* Stage 4 */}
            <article className="inv-stage-card" style={{ borderColor: 'rgba(6, 78, 59, 0.28)', background: 'linear-gradient(180deg, #FFFFFF 0%, #F5FBF8 100%)' }}>
              <div className="inv-stage-header">
                <span className="inv-stage-badge">Stage 04 • Commercial Readiness</span>
                <span className="inv-stage-pill">Preparing for Launch</span>
              </div>
              <h3>Current Position &amp; Planned Market Rollout</h3>
              <p>
                GETIT has progressed beyond the idea stage into a developed technology platform and is currently <strong>preparing for commercial launch</strong> — onboarding merchants, attracting shoppers, and establishing its presence in Nigeria&apos;s digital commerce ecosystem.
              </p>
              <div>
                <div style={{ fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#5F736B', marginBottom: '8px' }}>
                  Planned Initial Launch Cities (Pre-Launch Roadmap)
                </div>
                <div className="inv-city-chips">
                  {PLANNED_LAUNCH_CITIES.map((city) => (
                    <span key={city} className="inv-city-chip">
                      <MapPin size={13} />
                      <span>{city}</span>
                    </span>
                  ))}
                </div>
              </div>
              <p style={{ fontSize: '13.5px', color: '#5F736B', marginTop: '4px' }}>
                Long-term ambition includes structured expansion across additional Nigerian states, key African markets, and eventually international markets as commercial milestones are achieved.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 5: ABOUT GETIT (BUSINESS MODEL, CATEGORIES & ECOSYSTEM)     */}
      {/* =================================================================== */}
      <section id="about" className="inv-section inv-section-white">
        <div className="inv-container">
          <span className="inv-eyebrow">
            <Building2 size={13} />
            <span>About GETIT</span>
          </span>
          <h2 className="inv-section-title">
            A Hyper-Local, Multi-Category Digital Marketplace
          </h2>
          <p className="inv-section-lead">
            GETIT is designed to make everyday shopping more accessible and convenient for consumers while giving neighbourhood merchants, supermarkets, specialty retailers, and pharmacies digital reach to serve more customers in their surrounding areas.
          </p>

          {/* 6 Core Marketplace Categories */}
          <div className="inv-about-grid">
            {PLATFORM_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <div key={cat.title} className="inv-feature-card">
                  <div className="inv-icon-box">
                    <Icon size={21} />
                  </div>
                  <h3 style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 8px', color: '#064E3B' }}>
                    {cat.title}
                  </h3>
                  <p style={{ fontSize: '13.5px', color: '#334840', margin: 0 }}>{cat.desc}</p>
                </div>
              );
            })}
          </div>

          {/* 4 Integrated Platform Environments */}
          <div style={{ marginTop: '52px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <Layers size={18} color="#064E3B" />
              <h3 style={{ fontSize: '22px', fontWeight: 800, margin: 0, color: '#064E3B' }}>
                Four Integrated Platform Environments
              </h3>
            </div>
            <p style={{ fontSize: '14.5px', color: '#5F736B', margin: 0, maxWidth: '720px' }}>
              GETIT unifies consumer ordering, merchant operations, healthcare workflows, and executive governance under a single connected architecture.
            </p>

            <div className="inv-env-grid">
              {PLATFORM_ENVIRONMENTS.map((env) => (
                <div key={env.title} className="inv-env-card">
                  <span
                    style={{
                      display: 'inline-block',
                      fontSize: '10px',
                      fontWeight: 800,
                      letterSpacing: '0.09em',
                      textTransform: 'uppercase',
                      color: '#8F6D22',
                      background: '#FAF4E4',
                      border: '1px solid #E8D5A3',
                      padding: '3px 8px',
                      borderRadius: '999px',
                      marginBottom: '10px',
                    }}
                  >
                    {env.badge}
                  </span>
                  <h4 style={{ fontSize: '16.5px', fontWeight: 800, margin: '0 0 8px', color: '#064E3B' }}>
                    {env.title}
                  </h4>
                  <p style={{ fontSize: '13px', color: '#334840', margin: 0, lineHeight: 1.6 }}>
                    {env.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Delivery Logistics Arrangement Card (Bolt) */}
          <div
            style={{
              marginTop: '32px',
              padding: '24px 28px',
              borderRadius: '18px',
              background: 'linear-gradient(135deg, #FBF8F3 0%, #ECF7F2 100%)',
              border: '1.5px solid rgba(6, 78, 59, 0.2)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '20px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', flex: '1 1 520px' }}>
              <div className="inv-icon-box" style={{ marginBottom: 0, background: '#056B4B', flexShrink: 0 }}>
                <Truck size={22} />
              </div>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#056B4B', marginBottom: '4px' }}>
                  Last-Mile Logistics Integration
                </div>
                <h4 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 6px', color: '#064E3B' }}>
                  On-Demand Delivery Partnership with Bolt
                </h4>
                <p style={{ fontSize: '13.5px', color: '#334840', margin: 0, lineHeight: 1.6 }}>
                  GETIT integrates with <strong>Bolt</strong> as an on-demand delivery logistics arrangement to enable rapid motorbike and parcel dispatch from local stores to customers without requiring GETIT to finance a heavy capital-intensive owned vehicle fleet. <em>(Note: Bolt is an operational delivery logistics service partner and is not a shareholder or investor in GETIT.)</em>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 6: EXISTING SHAREHOLDER STRUCTURE                           */}
      {/* =================================================================== */}
      <section className="inv-section">
        <div className="inv-container">
          <span className="inv-eyebrow">
            <Users size={13} />
            <span>Existing Shareholder Structure</span>
          </span>
          <h2 className="inv-section-title">Current Proposed Ownership Breakdown</h2>
          <p className="inv-section-lead">
            GETIT&apos;s current ownership structure reflects the founding majority alongside the two early-stage investors who backed the company&apos;s development journey.
          </p>

          <OwnershipDonutChart
            title="Current Ownership Table (Pre-Transaction)"
            subtitle="Illustrative share count presented on a 10,000,000 total-share basis. No private personal contact or financial records are disclosed."
            shareholders={EXISTING_SHAREHOLDERS}
            centerLabel="Current Total"
            centerValue="100%"
            highlightNote="Current proposed ownership: Founder (75%), Dr. Joeseph Asamoah (15%), and Mr Jeremiah Dogbe (10%)."
          />
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 7: PROPOSED INVESTMENT OPPORTUNITY (SECONDARY SALE)         */}
      {/* =================================================================== */}
      <section id="opportunity" className="inv-section inv-section-emerald">
        <div className="inv-container">
          <span className="inv-eyebrow inv-eyebrow-dark">
            <TrendingUp size={13} />
            <span>Proposed Investment Opportunity • Indicative</span>
          </span>
          <h2 className="inv-section-title">
            10% Secondary Equity Available at an Indicative ₦3 Billion Valuation
          </h2>
          <p className="inv-section-lead">
            The founder is proposing to make <strong>10 percentage points</strong> of their existing 75% shareholding available to appropriately selected investors at an indicative company valuation of <strong>₦3,000,000,000</strong>.
          </p>

          {/* 7 Key Proposed Parameters */}
          <div className="inv-opp-metrics">
            <div className="inv-opp-card">
              <div className="inv-opp-card-label">Proposed Valuation</div>
              <div className="inv-opp-card-val inv-tabular">₦3,000,000,000</div>
              <div className="inv-opp-card-sub">Indicative (₦3 Billion)</div>
            </div>
            <div className="inv-opp-card">
              <div className="inv-opp-card-label">Proposed Equity Available</div>
              <div className="inv-opp-card-val inv-tabular">10%</div>
              <div className="inv-opp-card-sub">From Founder&apos;s 75% Stake</div>
            </div>
            <div className="inv-opp-card">
              <div className="inv-opp-card-label">Indicative Value Available</div>
              <div className="inv-opp-card-val inv-tabular">₦300,000,000</div>
              <div className="inv-opp-card-sub">Full 10% Allocation Value</div>
            </div>
            <div className="inv-opp-card">
              <div className="inv-opp-card-label">Value of 1% Ownership</div>
              <div className="inv-opp-card-val inv-tabular">₦30,000,000</div>
              <div className="inv-opp-card-sub">100,000 Illustrative Shares</div>
            </div>
            <div className="inv-opp-card">
              <div className="inv-opp-card-label">Indicative Share Price</div>
              <div className="inv-opp-card-val inv-tabular">₦300</div>
              <div className="inv-opp-card-sub">Per Whole Share</div>
            </div>
            <div className="inv-opp-card">
              <div className="inv-opp-card-label">Illustrative Total Shares</div>
              <div className="inv-opp-card-val inv-tabular">10,000,000</div>
              <div className="inv-opp-card-sub">100% Illustrative Base</div>
            </div>
            <div className="inv-opp-card" style={{ gridColumn: 'span 2', background: 'rgba(200, 162, 74, 0.14)', borderColor: 'rgba(243, 217, 146, 0.45)' }}>
              <div className="inv-opp-card-label" style={{ color: '#F3D992' }}>Illustrative Shares Available</div>
              <div className="inv-opp-card-val inv-tabular">1,000,000 Shares</div>
              <div className="inv-opp-card-sub">Whole shares only — no fractional share allocations</div>
            </div>
          </div>

          {/* Transparent Secondary Sale Clarification Banner */}
          <div
            style={{
              marginTop: '28px',
              padding: '22px 26px',
              borderRadius: '16px',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(243, 217, 146, 0.42)',
              display: 'flex',
              gap: '16px',
              alignItems: 'flex-start',
            }}
          >
            <Scale size={24} color="#F3D992" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <h3 style={{ fontSize: '17px', fontWeight: 800, margin: '0 0 6px', color: '#F3D992' }}>
                Important Structure Notice: Proposed Secondary Share Sale
              </h3>
              <p style={{ fontSize: '14px', color: 'rgba(255,255,255,0.9)', margin: 0, lineHeight: 1.65 }}>
                This opportunity is structured as a <strong>proposed secondary sale of existing founder-owned shares</strong>, not a new issuance of company shares. Accordingly, early investors&apos; ownership percentages remain undiluted, and <strong>proceeds from the share sale go to the selling shareholder</strong> unless a different legally documented arrangement is expressly agreed between the parties.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 8: INTERACTIVE INVESTMENT CALCULATOR                        */}
      {/* =================================================================== */}
      <section id="calculator" className="inv-section">
        <div className="inv-container">
          <span className="inv-eyebrow">
            <Award size={13} />
            <span>Interactive Equity Estimator</span>
          </span>
          <h2 className="inv-section-title">Interactive Investment Calculator</h2>
          <p className="inv-section-lead">
            Enter any proposed investment amount in Nigerian Naira or select a suggested tier below to calculate indicative shares, ownership percentage, whole-share allocation, and corresponding cash balance instantly.
          </p>

          <InvestmentCalculator onSelectForEnquiry={handleEnquireWithAmount} />
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 9: PROPOSED OWNERSHIP AFTER THE FULL 10% SALE               */}
      {/* =================================================================== */}
      <section id="ownership" className="inv-section inv-section-white">
        <div className="inv-container">
          <span className="inv-eyebrow">
            <TrendingUp size={13} />
            <span>Post-Transaction Scenario</span>
          </span>
          <h2 className="inv-section-title">Proposed Ownership After the Full 10% Sale</h2>
          <p className="inv-section-lead">
            If the full proposed 10% secondary allocation (1,000,000 illustrative shares) is acquired by new investors, the founder&apos;s shareholding moves from <strong>75% to 65%</strong> while early investors maintain their exact existing stakes without dilution.
          </p>

          {/* Visual Transfer Flow Callout */}
          <div
            style={{
              marginTop: '24px',
              padding: '18px 22px',
              borderRadius: '14px',
              background: '#ECF7F2',
              border: '1px solid rgba(6, 78, 59, 0.22)',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 800, color: '#064E3B', fontSize: '14px' }}>
                Founder Existing Stake: 75%
              </span>
              <ArrowRight size={16} color="#056B4B" />
              <span
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: '#FAF4E4',
                  border: '1px solid #E8D5A3',
                  color: '#8F6D22',
                  fontSize: '12.5px',
                  fontWeight: 800,
                }}
              >
                −10% Secondary Transfer to New Investors
              </span>
              <ArrowRight size={16} color="#056B4B" />
              <span style={{ fontWeight: 800, color: '#064E3B', fontSize: '14px' }}>
                Founder Retained Stake: 65%
              </span>
            </div>
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#056B4B' }}>
              Early Investors: 0% Dilution
            </span>
          </div>

          <OwnershipDonutChart
            title="Proposed Ownership Table (Post-Full 10% Sale)"
            subtitle="Founder transfers 10 percentage points (1,000,000 illustrative shares) from their 75% stake directly to New Investors."
            shareholders={POST_SALE_SHAREHOLDERS}
            centerLabel="Post-Sale Total"
            centerValue="100%"
            highlightNote="Proposed post-sale outcome: Founder (65%), Dr. Joeseph Asamoah (15%), Mr Jeremiah Dogbe (10%), and New Investors (10%)."
          />
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 10: INVESTMENT ENQUIRY                                      */}
      {/* =================================================================== */}
      <section id="contact" className="inv-section">
        <div className="inv-container">
          <span className="inv-eyebrow">
            <FileText size={13} />
            <span>Private Investor Enquiry</span>
          </span>
          <h2 className="inv-section-title">Submit an Investment Enquiry</h2>
          <p className="inv-section-lead">
            Selected prospective investors interested in reviewing verified company records, due-diligence materials, or discussing a proposed secondary allocation may submit an enquiry below.
          </p>

          <div className="inv-enquiry-grid">
            {/* Left: Due-Diligence Process & Direct Contact */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #E6E0D4',
                  borderRadius: '18px',
                  padding: '26px',
                  boxShadow: 'var(--inv-shadow-sm)',
                }}
              >
                <h3 style={{ fontSize: '19px', fontWeight: 800, color: '#064E3B', margin: '0 0 14px' }}>
                  Structured Private Process
                </h3>
                <div style={{ display: 'grid', gap: '14px' }}>
                  {[
                    {
                      step: '01',
                      title: 'Enquiry Registration',
                      desc: 'Submit your contact profile and indicative investment interest securely.',
                    },
                    {
                      step: '02',
                      title: 'Executive Review & Contact',
                      desc: 'Authorised GETIT leadership reviews your enquiry and reaches out directly.',
                    },
                    {
                      step: '03',
                      title: 'Verification & Due Diligence',
                      desc: 'Review verified corporate records, technical platform walkthrough, and governance documents.',
                    },
                    {
                      step: '04',
                      title: 'Legal Documentation & Approval',
                      desc: 'Formal share-transfer agreements, whole-share confirmation, and corporate approvals compliant with Nigerian law.',
                    },
                  ].map((s) => (
                    <div key={s.step} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                      <span
                        className="inv-tabular"
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: '9px',
                          background: '#064E3B',
                          color: '#F3D992',
                          fontSize: '12px',
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {s.step}
                      </span>
                      <div>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F1D17' }}>{s.title}</div>
                        <div style={{ fontSize: '13px', color: '#5F736B', lineHeight: 1.5 }}>{s.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  background: 'linear-gradient(145deg, #04382B 0%, #064E3B 100%)',
                  color: '#FFFFFF',
                  borderRadius: '18px',
                  padding: '24px 26px',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.12em', color: '#F3D992', textTransform: 'uppercase', marginBottom: '10px' }}>
                  Direct Investor Relations Desk
                </div>
                <div style={{ display: 'grid', gap: '12px', fontSize: '14px' }}>
                  <a
                    href={`mailto:${INVESTOR_CONSTANTS.COMPANY_EMAIL}`}
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#FFFFFF', textDecoration: 'none', fontWeight: 700 }}
                  >
                    <Mail size={16} color="#F3D992" />
                    <span>{INVESTOR_CONSTANTS.COMPANY_EMAIL}</span>
                  </a>
                  <a
                    href={INVESTOR_CONSTANTS.COMPANY_WEBSITE}
                    target="_blank"
                    rel="noreferrer"
                    style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#FFFFFF', textDecoration: 'none', fontWeight: 700 }}
                  >
                    <Globe size={16} color="#F3D992" />
                    <span>{INVESTOR_CONSTANTS.COMPANY_WEBSITE}</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Right: Validated Supabase Enquiry Form */}
            <InvestorEnquiryForm prefilledAmount={enquiryPrefillAmount} />
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 11: INVESTOR FAQ ACCORDION                                  */}
      {/* =================================================================== */}
      <section id="faqs" className="inv-section inv-section-white">
        <div className="inv-container">
          <span className="inv-eyebrow">
            <Shield size={13} />
            <span>Investor FAQs</span>
          </span>
          <h2 className="inv-section-title">Frequently Asked Questions</h2>
          <p className="inv-section-lead">
            Transparent answers on GETIT&apos;s development journey, proposed valuation, equity calculation, risk factors, and due-diligence process.
          </p>

          <InvestorFaqAccordion />
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 13: LEGAL & FINANCIAL DISCLAIMERS                           */}
      {/* =================================================================== */}
      <section className="inv-section" style={{ paddingTop: '52px', paddingBottom: '64px' }}>
        <div className="inv-container">
          <div className="inv-disclaimer-box" role="region" aria-label="Legal and Financial Disclaimers">
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px', marginBottom: '10px' }}>
              <Scale size={18} color="#8F6D22" />
              <h3 style={{ fontSize: '15px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#6E5216', margin: 0 }}>
                Important Legal &amp; Financial Disclaimer
              </h3>
            </div>
            <p style={{ fontSize: '13.5px', color: '#4B3A14', margin: '0 0 10px', lineHeight: 1.7, fontWeight: 600 }}>
              This page presents a proposed investment opportunity for informational purposes. The stated valuation, share price and equity allocations are indicative and subject to verification, due diligence, legal documentation and applicable corporate approvals. This is not a guarantee of investment returns or share liquidity. Any investment transaction must comply with applicable Nigerian company and securities laws.
            </p>
            <p style={{ fontSize: '12.5px', color: '#6E5216', margin: 0, lineHeight: 1.65 }}>
              This presentation is intended strictly for appropriately selected prospective investors and does not constitute a public offer, prospectus, or invitation to the general public to subscribe for securities. Submitting an enquiry through this webpage is separate from, and does not create, any legally binding investment contract or share transfer.
            </p>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 12: CONTACT & FOOTER                                        */}
      {/* =================================================================== */}
      <footer className="inv-footer">
        <div className="inv-container">
          <div className="inv-footer-grid">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '11px',
                    background: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  <img
                    src="/getit-logo-transparent.png"
                    alt="GETIT Logo"
                    width="32"
                    height="32"
                    loading="lazy"
                    style={{ width: '32px', height: '32px', objectFit: 'contain' }}
                  />
                </div>
                <div>
                  <div style={{ fontFamily: "'Outfit', sans-serif", fontSize: '20px', fontWeight: 900, color: '#FFFFFF', lineHeight: 1.1 }}>
                    GETIT
                  </div>
                  <div style={{ fontSize: '11px', color: '#F3D992', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    Digital Marketplace Platform
                  </div>
                </div>
              </div>
              <p style={{ fontSize: '13.5px', color: 'rgba(255,255,255,0.74)', maxWidth: '380px', margin: 0, lineHeight: 1.65 }}>
                GETIT: An idea backed by belief, built through investment, and developed for scale.
              </p>
            </div>

            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#F3D992', marginBottom: '14px' }}>
                Navigation
              </div>
              <div style={{ display: 'grid', gap: '10px', fontSize: '13.5px' }}>
                <a href="#about" onClick={(e) => { e.preventDefault(); scrollToSection('about'); }}>
                  About GETIT
                </a>
                <a href="#opportunity" onClick={(e) => { e.preventDefault(); scrollToSection('opportunity'); }}>
                  Investment Opportunity
                </a>
                <a href="#calculator" onClick={(e) => { e.preventDefault(); scrollToSection('calculator'); }}>
                  Investment Calculator
                </a>
                <a href="#faqs" onClick={(e) => { e.preventDefault(); scrollToSection('faqs'); }}>
                  FAQs
                </a>
                <a href="#contact" onClick={(e) => { e.preventDefault(); scrollToSection('contact'); }}>
                  Contact
                </a>
              </div>
            </div>

            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#F3D992', marginBottom: '14px' }}>
                Official Contact
              </div>
              <div style={{ display: 'grid', gap: '10px', fontSize: '13.5px' }}>
                <div style={{ fontWeight: 800, color: '#FFFFFF' }}>GETIT</div>
                <a href={INVESTOR_CONSTANTS.COMPANY_WEBSITE} target="_blank" rel="noreferrer">
                  Website: {INVESTOR_CONSTANTS.COMPANY_WEBSITE}
                </a>
                <a href={`mailto:${INVESTOR_CONSTANTS.COMPANY_EMAIL}`}>
                  Email: {INVESTOR_CONSTANTS.COMPANY_EMAIL}
                </a>
              </div>
            </div>
          </div>

          <div
            style={{
              paddingTop: '24px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              fontSize: '12px',
              color: 'rgba(255,255,255,0.6)',
            }}
          >
            <span>© {new Date().getFullYear()} GETIT. Informational Presentation for Selected Prospective Investors.</span>
            <span>Proposed / Indicative Figures • Not a Public Offer</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
