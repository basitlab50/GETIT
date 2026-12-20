import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

const INVESTOR_FAQS = [
  {
    q: 'What is GETIT?',
    a: 'GETIT is a hyper-local, multi-category digital marketplace connecting consumers with nearby merchants, supermarkets, grocery stores, meat and cold stores, fresh produce vendors, specialist retailers, and pharmacy / healthcare-related service providers through one unified technology platform.',
  },
  {
    q: 'How long has GETIT been in development?',
    a: 'GETIT has undergone approximately 18 months of planning, software engineering, infrastructure setup, third-party API integrations, testing, and operational preparation to progress from an initial idea into a developed marketplace preparing for commercial launch.',
  },
  {
    q: 'Who are the original investors?',
    a: 'GETIT was initially backed by two early-stage investors: Dr. Joeseph Asamoah, who invested US$30,000 at the original idea stage in exchange for 15% equity under the original ownership arrangement (and holds a separate contractual role supporting marketing activities), and Mr Jeremiah Dogbe, who invested a further US$50,000 to support ongoing platform development and completion in exchange for 10% equity.',
  },
  {
    q: 'What is the proposed valuation?',
    a: 'The proposed secondary share-sale opportunity is presented at an indicative company valuation of ₦3,000,000,000 (₦3 billion). This valuation is proposed and indicative, subject to verification of company records, independent due diligence, legal documentation, and applicable corporate approvals.',
  },
  {
    q: 'How much equity is available?',
    a: 'Up to 10% of the company (1,000,000 illustrative shares at ₦300 per share, representing an indicative value of ₦300,000,000) is proposed for sale from the founder’s existing 75% shareholding. This is a proposed secondary sale of existing founder shares, not a new share issuance, so early investors’ existing ownership percentages remain unchanged.',
  },
  {
    q: 'How is ownership calculated?',
    a: 'Under the illustrative structure of 10,000,000 total shares at ₦300 per share (₦30,000,000 per 1% ownership), indicative ownership equals Investment Amount ÷ ₦3,000,000,000 × 100. Because actual shares must be whole shares, no fractional shares are allocated — final whole-share estimates are rounded down to the nearest whole share, with any unallocated cash balance reflected clearly in legal transfer documentation.',
  },
  {
    q: 'Does my investment guarantee a return?',
    a: 'No. Equity ownership in a private technology company involves substantial commercial, operational, and market risk, including the possible loss of capital. Neither GETIT nor the selling shareholder guarantees dividends, capital appreciation, revenue targets, or any specific financial return.',
  },
  {
    q: 'Can I sell my shares whenever I want?',
    a: 'No. Shares in a private company are illiquid and are not traded on a public stock exchange. Any future transfer or resale of shares is subject to company constitutional documents (such as shareholders’ agreements and pre-emption rights), board approvals, buyer availability, and applicable Nigerian company and securities laws.',
  },
  {
    q: 'How can I request further information?',
    a: 'Prospective investors can submit an enquiry directly using the Investment Enquiry form on this page or email admin@getitng.com. Authorised GETIT leadership handles all confidential information requests and corporate document access separately from this informational webpage.',
  },
  {
    q: 'What happens after I submit an investment enquiry?',
    a: 'Your enquiry is recorded securely for review by authorised GETIT administrators. Submitting an enquiry does not transfer shares or request payment. If selected to proceed, GETIT’s team will contact you to arrange an introductory call, confidentiality (NDA) execution where appropriate, company records verification, independent due diligence, and formal legal share-transfer documentation compliant with applicable Nigerian laws.',
  },
];

/**
 * Reusable Investor FAQ Accordion
 */
export default function InvestorFaqAccordion() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <div className="inv-faq-list">
      {INVESTOR_FAQS.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div key={item.q} className={`inv-faq-item ${isOpen ? 'open' : ''}`}>
            <button
              type="button"
              className="inv-faq-trigger"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? -1 : idx)}
            >
              <span>{item.q}</span>
              <span
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '999px',
                  background: isOpen ? '#064E3B' : '#FBF8F3',
                  color: isOpen ? '#FFFFFF' : '#064E3B',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  border: '1px solid #E6E0D4',
                }}
              >
                {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </span>
            </button>
            {isOpen && <div className="inv-faq-body">{item.a}</div>}
          </div>
        );
      })}
    </div>
  );
}
