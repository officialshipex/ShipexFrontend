import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import { useBranding } from "../../context/BrandingContext";
import { Logo } from "../Logo";

/*
 * Privacy / Refund & Cancellation / Terms pages for white-label companies. The footer links on the login, employee
 * login and register pages used to send every company's visitors to shipexindia.com. Each company now gets these
 * pages on its own domain, under its own name and support contact (policyLinks below decides where a link goes).
 */

// Where the policy links point: the platform's own company keeps its existing website pages; every other company
// gets the in-app pages below.
export function policyLinks(isDefaultCompany) {
  if (isDefaultCompany) {
    return {
      privacy: "https://www.shipexindia.com/privacy-policy",
      refund: "https://www.shipexindia.com/refund-cancellation",
      terms: "https://www.shipexindia.com/terms-conditions",
    };
  }
  return { privacy: "/privacy-policy", refund: "/refund-cancellation", terms: "/terms-conditions" };
}

const Section = ({ title, children }) => (
  <section className="mb-6">
    <h2 className="text-[15px] font-[700] text-gray-800 mb-2">{title}</h2>
    <div className="text-[13px] leading-6 text-gray-600 space-y-2">{children}</div>
  </section>
);

function privacy(name, contact) {
  return [
    ["Introduction", [`${name} ("we", "us") provides an online shipping platform that lets businesses book, track and manage shipments with courier partners. This policy explains what information we collect, why, and how we protect it.`]],
    ["Information we collect", [
      "Account details: your name, business name, email address, mobile number and login credentials.",
      "KYC and billing details: PAN, GSTIN, Aadhaar (where you choose to verify with it), bank account details and billing address, used only to verify your business and to settle payments.",
      "Shipment details: pickup and delivery addresses, recipient names and phone numbers, package and order details you enter or import.",
      "Usage details: device, browser and log information collected when you use the platform, used for security and to improve the service.",
    ]],
    ["How we use information", [
      "To create and run your account, book shipments with courier partners, generate labels, invoices and manifests, and process COD remittances and wallet payments.",
      "To send service messages about your account and shipments (email, SMS or WhatsApp).",
      "To prevent fraud, meet legal and tax obligations, and resolve disputes.",
    ]],
    ["Sharing", [
      "Shipment details are shared with the courier partner that carries the shipment, and payment details with our payment gateways and banks, only as needed to provide the service.",
      "We do not sell your personal information. We may disclose information where required by law or by a lawful order of a government authority.",
    ]],
    ["Storage and security", ["Information is stored on secured servers with access limited to authorised staff. Payment card details are handled by our payment gateway and are never stored by us."]],
    ["Your choices", [`You can view and update your profile details from your account. To ask for a copy or deletion of your data, contact us at ${contact}. Some records (such as invoices) must be kept for the period required by law.`]],
    ["Changes", ["We may update this policy from time to time. The latest version is always available on this page."]],
  ];
}

function refund(name, contact) {
  return [
    ["Wallet recharges", [
      `Shipping charges on ${name} are paid from your prepaid wallet. Amounts added to the wallet are used to pay for shipments and related charges.`,
      `If you close your account, the unused wallet balance (after any pending charges, weight discrepancies and dues are settled) can be refunded to your registered bank account on request to ${contact}.`,
    ]],
    ["Cancelling a shipment", [
      "A shipment can be cancelled from the platform before it is picked up by the courier partner.",
      "When a shipment is cancelled before pickup, the shipping charge is credited back to your wallet once.",
      "A shipment that has already been picked up cannot be cancelled. If it is returned, return-to-origin (RTO) charges apply as per your rate card.",
    ]],
    ["Weight discrepancies", ["If the courier partner's measured weight is higher than the declared weight, the difference is charged to your wallet. You can raise a dispute with supporting photos from the platform within the time shown there; if the dispute is accepted, the amount is credited back."]],
    ["Failed or duplicate payments", ["If money is debited from your bank but not added to your wallet, or is charged twice, it is refunded to the original payment method, usually within 5–7 working days after we confirm it with the payment gateway."]],
    ["Contact", [`For any refund or cancellation question, write to ${contact}.`]],
  ];
}

function terms(name, contact) {
  return [
    ["Acceptance", [`By creating an account on or using ${name}, you agree to these terms. If you use the platform on behalf of a business, you confirm you are authorised to accept them for that business.`]],
    ["The service", [`${name} lets you compare courier services, book shipments, print labels, track shipments, and receive COD remittances. Shipments are carried by third-party courier partners, and their delivery timelines are estimates, not guarantees.`]],
    ["Your account", [
      "You must give true and complete information, including KYC details, and keep your login details private. You are responsible for all activity on your account.",
      "We may suspend an account that breaks these terms, is used for fraud, or has unpaid dues.",
    ]],
    ["Shipments", [
      "You are responsible for correct addresses, weights, dimensions, declared values and packaging.",
      "Prohibited, dangerous, illegal or restricted goods must not be shipped. You are liable for any loss, fine or claim arising from such goods.",
      "Charges are as per your active rate card, including any applicable COD, RTO, weight-discrepancy and other charges, plus GST.",
    ]],
    ["COD remittance", ["Cash collected on delivery is remitted to your registered bank account as per the remittance cycle shown in the platform, after deducting any amounts you owe."]],
    ["Lost or damaged shipments", ["Claims for shipments lost or damaged in transit are handled as per the courier partner's liability terms and the limits shown in the platform. Claims must be raised within the time allowed there, with the required proof."]],
    ["Liability", [`${name}'s total liability for any claim is limited to the shipping charges paid for the shipment concerned. We are not liable for indirect or consequential losses.`]],
    ["Changes and contact", [`We may update these terms; continued use of the platform means you accept the updated terms. Questions: ${contact}.`]],
  ];
}

const PAGES = {
  privacy: { title: "Privacy Policy", build: privacy },
  refund: { title: "Refund & Cancellation Policy", build: refund },
  terms: { title: "Terms & Conditions", build: terms },
};

export default function PolicyPage({ kind }) {
  const { companyDisplayName, supportEmail, supportPhone } = useBranding();
  const page = PAGES[kind] || PAGES.terms;
  const name = companyDisplayName || "us";
  const contact = [supportEmail, supportPhone].filter(Boolean).join(" or ") || "our support team";

  useEffect(() => {
    document.title = `${page.title} | ${name}`;
  }, [page.title, name]);

  const links = policyLinks(false);
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-gray-100 px-4 sm:px-8 py-3 flex items-center justify-between">
        <Link to="/login" aria-label={name}><Logo alt={name} className="h-9 md:h-10 max-w-[200px] object-contain" /></Link>
        <Link to="/login" className="text-[12px] font-[600] text-brand-primary">Log in</Link>
      </header>
      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-8">
        <h1 className="text-[22px] font-[800] text-gray-900 mb-1">{page.title}</h1>
        <p className="text-[12px] text-gray-400 mb-8">{name}</p>
        {page.build(name, contact).map(([title, paras]) => (
          <Section key={title} title={title}>
            {paras.map((p) => <p key={p}>{p}</p>)}
          </Section>
        ))}
        <nav className="mt-10 pt-4 border-t border-gray-100 flex flex-wrap gap-4 text-[12px] font-[600] text-gray-500">
          <Link to={links.privacy} className="hover:text-gray-900">Privacy Policy</Link>
          <Link to={links.refund} className="hover:text-gray-900">Refund & Cancellation Policy</Link>
          <Link to={links.terms} className="hover:text-gray-900">Terms & Conditions</Link>
        </nav>
        <p className="mt-4 text-[11px] text-gray-400">© {new Date().getFullYear()} {name}. All rights reserved.</p>
      </main>
    </div>
  );
}
