import type { Metadata } from 'next'

import { LegalSection as Section, LegalSubHeading as SubHeading } from '@/public/legal/legal-document'
import { LegalPageShell } from '@/public/legal/legal-page-shell'
import { COMPANY_NAME, companyAbnLabel } from '@/lib/legal/company'
import { publicPageMetadata } from '@/lib/page-metadata'

export const metadata: Metadata = publicPageMetadata({
  path: '/privacy-policy',
  title: 'Privacy Policy | Unite Group',
  description:
    'How Unite Group handles personal information for the Unite-Group Application operated by Unite-Group Nexus Pty Ltd.',
})

const LAST_UPDATED = '26 December 2026'
const CONTACT_EMAIL = 'contact@unite-group.in'
const COMPANY = COMPANY_NAME
const APP_URL = 'https://unite-group.in'

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      tone="site"
      title="Privacy Policy"
      lastUpdated={LAST_UPDATED}
      breadcrumb={[{ label: 'Unite Group', href: '/' }, { label: 'Privacy Policy' }]}
      related={[
        { href: '/terms-of-service', label: 'Terms of service' },
        { href: '/cards/terms', label: 'Card order terms' },
      ]}
    >
        <Section title="1. Overview">
          <p>
            {COMPANY} ({companyAbnLabel()}) (&#8220;we&#8221;, &#8220;our&#8221;, &#8220;us&#8221;) operates the Unite-Group Application
            (the &#8220;Application&#8221;) available at{' '}
            <a href={APP_URL}>{APP_URL}</a>. This Privacy Policy explains
            how we collect, use, disclose, and safeguard information in connection with the Application.
          </p>
          <p>
            <a href={APP_URL}>unite-group.in</a> is the public website of {COMPANY}, where
            we sell the Living Business Card. The Application itself is a private, single-operator business management
            platform. By accessing or using the Application, you acknowledge this policy.
          </p>
          <p>
            We are bound by the <em>Privacy Act 1988</em> (Cth) and the Australian Privacy Principles (APPs)
            contained in that Act. Where we interact with users or data subjects in the European Economic Area,
            we also comply with the General Data Protection Regulation (GDPR) to the extent applicable.
          </p>
        </Section>

        <Section title="2. Information We Collect">
          <SubHeading>2.1 Account and Authentication Data</SubHeading>
          <p>
            We use Google OAuth (via Supabase Auth) for sign-in. When you authenticate, we receive your
            Google account email address, name, and profile picture. We do not receive or store your Google password.
          </p>

          <SubHeading>2.2 Third-Party Integration Data</SubHeading>
          <p>
            The Application connects to third-party services on your behalf. The following data may be accessed
            and stored in an encrypted credentials vault:
          </p>
          <ul>
            <li><strong>Xero:</strong> OAuth access tokens, refresh tokens, and tenant identifiers for linked Xero organisations. Financial data (invoices, transactions, revenue figures) is fetched in real time and may be temporarily cached.</li>
            <li><strong>Gmail / Google Calendar / Google Drive:</strong> OAuth tokens permitting read and send access to email, calendar events, and Drive documents. Message content, calendar entries, and file metadata are processed locally within the Application and not transferred to third parties.</li>
            <li><strong>Linear:</strong> API token for project and issue management. Issue titles, descriptions, and status updates are accessed.</li>
            <li><strong>Social Platforms (Facebook, LinkedIn, TikTok):</strong> OAuth tokens for publishing and analytics. Post content and engagement metrics are accessed.</li>
          </ul>
          <p>
            All OAuth tokens are encrypted at rest using AES-256-GCM via the Supabase Vault (pgsodium). Tokens
            are stored in a private Supabase PostgreSQL database hosted on Supabase&#8217;s AWS infrastructure
            in ap-southeast-2 (Sydney).
          </p>

          <SubHeading>2.3 Usage and Technical Data</SubHeading>
          <p>
            We collect standard server logs including IP addresses, browser type, pages visited, and timestamps.
            Vercel (our hosting provider) retains deployment and request logs, provides error monitoring via
            Vercel Observability, and Vercel Analytics for aggregated usage data.
          </p>
          <p>
            On our public pages we also run our own first-party analytics, stored in our Supabase database. It records
            which page was viewed, which buttons and videos were used, the website you came from (the site name only), a
            random identifier that lives in your browser tab until you close it, a general device type (phone, tablet or
            desktop), your country, and any campaign tags (such as utm_source) carried in the link you followed. It uses no cookies, collects no personal information, does not store your IP
            address, and is not shared with advertisers or other third parties. If your browser sends Do Not Track or
            Global Privacy Control, we do not record anything. We delete these records once they are older than 13 months. The deletion runs whenever the site is in use, so
            a record can be held a little longer if the site is quiet.
          </p>
        </Section>

        <Section title="3. How We Use Information">
          <p>We use collected information for the following purposes:</p>
          <ul>
            <li>Operating and improving the Application&#8217;s functionality</li>
            <li>Authenticating and authorising access to the Application</li>
            <li>Fetching, displaying, and acting on business data from connected integrations</li>
            <li>Generating reports, dashboards, and AI-assisted insights</li>
            <li>Diagnosing technical errors and maintaining system health</li>
            <li>Complying with legal obligations under Australian law</li>
          </ul>
          <p>
            We do not sell, rent, or share your personal information with third parties for marketing purposes.
            We do not use your data to train AI models or share it with AI providers beyond the minimum required
            to process a given request (e.g., sending an excerpt to the Anthropic API to generate a summary).
          </p>
        </Section>

        <Section title="4. Google API Scopes">
          <p>
            The Application requests the following Google OAuth scopes to provide its features. Use of
            information received from Google APIs adheres to the{' '}
            <a href="https://developers.google.com/terms/api-services-user-data-policy">
              Google API Services User Data Policy
            </a>
            , including the Limited Use requirements.
          </p>
          <ul>
            <li><code>openid</code>, <code>profile</code>, <code>email</code> — identity and sign-in</li>
            <li><code>gmail.readonly</code>, <code>gmail.modify</code>, <code>gmail.send</code> — email inbox access and outgoing email</li>
            <li><code>calendar.readonly</code> — calendar events for scheduling features</li>
            <li><code>drive.readonly</code> — reading documents from a designated Drive folder for the notes vault</li>
            <li><code>offline_access</code> — refresh tokens so connections persist without repeated sign-in</li>
          </ul>
          <p>
            Data obtained through Google APIs is used solely to provide the Application&#8217;s features to
            the authorised operator. It is not transferred to third parties, used for advertising, or
            combined with data from other sources except as necessary to operate the Application.
          </p>
        </Section>

        <Section title="5. Data Storage and Security">
          <p>
            Application records are stored in a Supabase PostgreSQL database hosted in the <strong>ap-southeast-2 (Sydney)</strong> AWS
            region. Row-Level Security (RLS) policies ensure data is accessible only to the authorised account
            holder. Enquiry alert email copies are also processed and retained as described in section 10.
          </p>
          <p>
            OAuth tokens and credentials are encrypted at rest using AES-256-GCM. Database connections use TLS
            in transit. The Application is hosted on Vercel&#8217;s global edge network with HTTPS enforced.
          </p>
          <p>
            We retain audit logs of sensitive operations (credential access, financial data changes) for a
            minimum of seven years in accordance with Australian financial record-keeping requirements under
            the <em>Corporations Act 2001</em> (Cth).
          </p>
        </Section>

        <Section title="6. Third-Party Service Providers">
          <p>
            We engage the following sub-processors in providing the Application:
          </p>
          <table>
            <thead>
              <tr><th>Provider</th><th>Purpose</th><th>Data Region</th></tr>
            </thead>
            <tbody>
              <tr><td>Supabase (Auth + DB)</td><td>Authentication, database</td><td>AWS ap-southeast-2</td></tr>
              <tr><td>Vercel</td><td>Hosting, edge functions</td><td>Global / US</td></tr>
              <tr><td>Anthropic</td><td>AI completions (Claude API)</td><td>US</td></tr>
              <tr><td>Google (OAuth + APIs)</td><td>Authentication, Gmail, Calendar, Drive</td><td>Global</td></tr>
              <tr><td>Xero</td><td>Accounting data</td><td>AU / NZ</td></tr>
              <tr><td>Twilio SendGrid</td><td>Enquiry alert emails (first name, business name and package requested)</td><td>Overseas / US</td></tr>
              <tr><td>Mailtrap</td><td>Living card order emails, such as the order alert to us, your welcome email, and the email that brings us the card details you send after buying. These carry what you gave us when you ordered or sent your card details, and details of your order and payments. Once card enquiry forms are switched on, Mailtrap also carries the emails about a card enquiry, which can go to the card owner and to us and can include what the visitor typed (including any name and reply email) and the card it came from.</td><td>Overseas / US</td></tr>
            </tbody>
          </table>
          <p>
            Each provider is bound by its own privacy policy and data processing agreements. We only share
            the minimum data necessary for the provider to deliver its service.
          </p>
        </Section>

        <Section title="7. Your Rights">
          <p>
            As the authorised operator of the Application, you have the right to:
          </p>
          <ul>
            <li>Access and download a copy of data associated with your account</li>
            <li>Correct inaccurate information</li>
            <li>Request deletion of your account and associated data (subject to legal retention requirements)</li>
            <li>Withdraw consent for third-party integrations at any time (by disconnecting them within the Application or revoking OAuth access at the provider)</li>
            <li>Lodge a complaint with the Office of the Australian Information Commissioner (OAIC) at <a href="https://www.oaic.gov.au">oaic.gov.au</a></li>
          </ul>
          <p>
            If you are located in the EEA or UK, you may also have rights under GDPR / UK GDPR including
            portability and the right to object to processing.
          </p>
        </Section>

        <Section title="8. Cookies and Tracking">
          <p>
            The Application uses a single session cookie managed by Supabase Auth (PKCE flow) to maintain
            your authenticated session. No third-party advertising cookies are used. Vercel Analytics uses
            privacy-preserving, aggregated data without fingerprinting or cross-site tracking.
          </p>
        </Section>

        <Section title="9. Children's Privacy">
          <p>
            The Application is not intended for, and does not knowingly collect information from, persons
            under 18 years of age.
          </p>
        </Section>

        <Section title="10. Website Enquiries and Free Audits">
          <p>
            When you request a free audit or ask about our services at{' '}
            <a href={`${APP_URL}/grow`}>{APP_URL}/grow</a>, at an event, or
            through a referral link, we collect your name, email address, and optionally your phone number,
            business name, website address, the package you are interested in, and anything you tell us in the
            message box. We also record how you reached us (for example &#8220;event&#8221; or &#8220;LinkedIn&#8221;).
          </p>
          <p>
            We use this information to run the audit you asked for, send you the results, and reply to your
            enquiry. We look at your business&#8217;s public website and public listings (such as your Google
            Business Profile) to prepare the audit.
          </p>
          <p>
            When you ask for a new website at{' '}
            <a href={`${APP_URL}/get-a-website`}>{APP_URL}/get-a-website</a>, we collect your name, business
            name, email address, and optionally your phone number and current website address. We also collect your
            answers about what you sell, what you want the website to do, your photos, any link to them, your social
            media pages, your budget and timing, and whether you would like a call. You can also choose to tell us who your ideal
            customer is, the kinds of jobs you have done recently and their rough prices, whether your visits from
            Google have dropped, and whether bulk pages, AI articles or paid links were added to your site. Please do
            not include details that identify your customers. We use this information to look at your business and your
            current website, prepare a plan and quote, and reply to your enquiry. We store it in our customer database
            and show an alert inside the Application with your business name, or your first name if you gave no
            business name. We do not send this enquiry through SendGrid.
          </p>
          <p>
            With every enquiry we also save how you reached us, which consent boxes you ticked, and the IP address and
            browser details sent with the form.
          </p>
          <p>
            We send you marketing emails only if you tick the marketing box. You can unsubscribe from any
            marketing email, or email{' '}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>, and we will stop.
          </p>
          <p>
            We store enquiries in our customer database (hosted with Supabase), which only {COMPANY} staff can
            access. Except for new website requests, we also send your first name, business name and the package requested through SendGrid
            to our alert mailbox, with a sign-in link to the enquiry. Contact details and your message
            stay in the Application. SendGrid processes this alert overseas; the email copy is retained
            according to the alert mailbox account settings. We do not sell your information. We keep enquiry records for as long as needed to respond and
            follow up, unless you ask us to delete them sooner.
          </p>
          <p>
            When a deletion request is actioned, our founder, Phill McGurk, first removes the
            alert delivery log and activity timeline entries for your enquiries (the delivery log holds only an
            internal reference and a keyed value used to spot repeat enquiries), removes any alert shown inside the
            Application for a new website request, and checks that no such alert is left. Our founder then deletes
            every enquiry made from your email address and the enquiry alert email copies from the alert mailbox, subject to legal retention requirements. You can ask to see, correct or delete your information at any time by emailing{' '}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="11. Changes to This Policy">
          <p>
            We may update this Privacy Policy from time to time. The &#8220;Last updated&#8221; date at the
            top of this page indicates when the most recent revision was made. Continued use of the Application
            after changes are posted constitutes acceptance of the revised policy.
          </p>
        </Section>

        <Section title="12. Contact Us">
          <p>
            For privacy enquiries, to exercise your rights, or to report a concern, contact:
          </p>
          <address style={{ fontStyle: 'normal', lineHeight: 1.8 }}>
            <strong>{COMPANY}</strong><br />
            Australia<br />
            Email:{' '}
            <a href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </address>
          <p>
            We will respond to privacy requests within 30 days in accordance with the Australian Privacy
            Principles.
          </p>
        </Section>

        <Section title="13. Public Website and Living Business Cards">
          <p>
            This section covers the public parts of our website, including the Living Business Card pages. It applies
            in addition to the sections above.
          </p>
          <SubHeading>13.1 What we collect, and why</SubHeading>
          <ul>
            <li>
              <strong>People who buy a card:</strong> your name, email address, billing address and phone number, collected
              at checkout so we can take payment, send a tax invoice and contact you about your order.
            </li>
            <li>
              <strong>Card owners:</strong> the logo, business name and contact details you want shown on your card, and,
              if you choose to tell us, where we met. We use these to supply, host and support your card.
            </li>
            <li>
              <strong>Card visitors:</strong> enquiry forms on cards are not switched on yet. When a card has an enquiry or
              feedback form, we will collect what a visitor types into it, including any name or contact details they
              give, store it, and, where we can, pass it to the card owner by email.
            </li>
            <li>
              <strong>Everyone:</strong> standard server logs (IP address, browser type, pages visited and times) to keep
              the site running and secure.
            </li>
          </ul>
          <p>We do not collect any of this to sell it. We do not sell your personal information.</p>

          <SubHeading>13.2 Who receives it</SubHeading>
          <ul>
            <li>
              Enquiry forms on cards are not switched on yet. When they are, messages will be stored and, where we can,
              passed to the card owner by email.
            </li>
            <li>
              Stripe, and {COMPANY}, which takes the card payment. Stripe collects your payment
              details at checkout; we do not see your full card number.
            </li>
            <li>Supabase, which hosts our database.</li>
            <li>Vercel, which hosts the website and keeps request logs.</li>
            <li>SendGrid, which delivers the emails our system sends.</li>
            <li>
              Mailtrap, which delivers the emails sent when you buy a card, including our order alert, your welcome email,
              and the email that brings us the card details you send after buying. When a card&#8217;s enquiry form is
              switched on, Mailtrap also delivers the emails about an enquiry, which can go to the card owner and to us.
            </li>
            <li>ElevenLabs, which provides the voice agent that answers calls to the Margot phone line, and Twilio, the phone carrier for that line.</li>
          </ul>
          <p>
            Our database administrators can technically read enquiries sent through a card. We do not disclose your
            information to anyone else unless the law requires it.
          </p>

          <SubHeading>13.3 How long we keep it</SubHeading>
          <p>
            We keep order and enquiry records only as long as we need them to supply your card and respond to you, and we
            delete them when you ask us to, except that records we must keep by law, such as tax records, are kept for as
            long as the law requires.
          </p>

          <SubHeading>13.4 Access, correction, deletion and complaints</SubHeading>
          <p>
            You can ask to access, correct or delete the information we hold about you by emailing{' '}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. If you are unhappy with how
            we handle your information, you can complain to us at the same address. You can also complain to the Office of
            the Australian Information Commissioner (OAIC) at{' '}
            <a href="https://www.oaic.gov.au">www.oaic.gov.au</a> or on 1300 363 992.
          </p>
          <SubHeading>13.5 Calls to the Margot phone line</SubHeading>
          <p>
            Calls to the Margot phone line are answered by an AI assistant, not a person. Calls may be recorded and
            transcribed so we can follow up, and a summary of the call is stored in our CRM, together with any name,
            business, email address or reason for calling that you give.
          </p>
        </Section>
    </LegalPageShell>
  )
}
