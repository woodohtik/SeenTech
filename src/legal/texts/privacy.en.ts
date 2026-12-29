// A translation of privacy.ar.ts, section by section and line by line. The Arabic
// text is the one that counts; a change is made there first and translated here.
import { BUSINESS_INFO as B } from '../../constants/businessInfo';
import { LEAD_RETENTION_PARAGRAPH, TRIAL_IDENTITY_PARAGRAPH } from '../leadRetention';

export const TITLE = 'Privacy policy';

export const TEXT = `
### Who we are
Seen is a cloud platform for running tailoring shops, fabric shops and similar shops: orders, measurements, customers, point of sale, inventory and invoices. It is operated by ${B.legalName.en}, unified national number ${B.unifiedNumber}, whose national address is: ${B.nationalAddress.en}.

**Privacy contact:** for anything about your data, write to us at ${B.email} with the subject "Privacy", or on WhatsApp at ${B.supportPhone}.

### Our role and the shop's
- **Data of the shop owner, the shop's staff, referral partners and visitors of our website:** Seen is the controller responsible for it.
- **Data of the shop's customers** (name, mobile number, measurements, orders, invoices): the shop is the controller. Seen processes it on the shop's behalf, only to provide the service to the shop, does not use it for any other purpose, and does not contact the shop's customers on its own account.
- If you are a customer of a shop that uses Seen and want to see, correct or delete your data, contact the shop first. If that is not possible, write to us and we pass your request to the shop.

### The data we collect
We collect data from you directly when you sign up and use the system, from Google if you choose to sign in with your Google account, and automatically from your device (technical data).

| Data | Examples | Required? |
| --- | --- | --- |
| Account data | Name, email address, mobile number, password (stored hashed; we cannot read it), and staff quick sign-in codes (hashed) | Yes. Without it we cannot create the account |
| When signing in with Google | The name and email address Google sends. We do not receive your Google account password | Optional. You can sign up with an email address |
| Shop data | Trade name, address, branches | Yes |
| Additional shop data | Commercial registration, VAT number, logo, the shop's location on the map | Optional. The VAT number is needed only if you want to issue tax invoices |
| Operating data | Sales, orders, customers with their measurements and preferences, inventory, shifts, payments, invoices, and design pictures the shop uploads | Entered by the shop as it needs |
| Subscription data | The plan, the amounts paid, the transfer's reference number and the picture of its proof. We do not store bank card details | Yes, for a paid subscription |
| Referral programme data | The beneficiary's name and IBAN when a transfer of the rewards balance is requested | Only for those who request a withdrawal |
| Technical data | IP address, device and browser type, the device identifier for notifications if you turn them on, and error logs | Collected automatically to run and protect the service |
| Requests from website visitors | Name, mobile number and type of business in the "Book a demo" or "Register your interest" form | Optional |

### Data we do not collect
Today we use no advertising trackers and no tools that analyse visitors' behaviour. If we add any of them in the future, it will not run until you agree in the cookie settings, and we will update this policy before that. We do not ask for health data, and we ask the shop not to write health information in the notes fields.

### Why we use your data, and on what basis

| Purpose | Basis |
| --- | --- |
| Providing and running the service and keeping your shop's data | Performing our agreement with you (the terms of use) |
| Managing the subscription, the payments and the referral programme | Performing our agreement with you |
| Sending the shop's invoices to the Zakat, Tax and Customs Authority when the shop connects its account | A legal obligation on the shop, and performing our agreement with it |
| Keeping our financial records | A legal obligation |
| Protecting the platform, preventing misuse and detecting faults | A legitimate interest, ours and yours, in a safe and stable service; it does not cover sensitive data |
| The support team entering your shop's data | Your consent inside the system each time, and the entry is recorded |
| Contacting you in reply to a "Book a demo" or "Register your interest" form | Your consent when you send the form |
| The smart assistant | The shop owner turning it on; the owner can turn it off at any time |
| Push notifications | Your permission to the browser or the device |
| Marketing messages | Your consent only, and you can stop them at any time |

We do not sell your data, we do not share it with anyone for marketing purposes, and we make no automated decisions that affect your rights.

### Who processes the data with us, and where
We use providers of technical services, each within its own function:

| Provider | Function | What reaches it | Place of processing |
| --- | --- | --- | --- |
| Supabase | Database, sign-in, file storage | All account and shop data | South Korea (Seoul) |
| Vercel | Hosting the application and running the server | The requests passing through and the IP address | South Korea (Seoul) for the server, and a worldwide delivery network for the site's static files |
| Google (Firebase Cloud Messaging) | Push notifications, for those who turn them on | The device identifier and the text of the notification | Google's servers in the United States and other countries |
| Google (sign-in) | Signing in with a Google account, for those who choose it | Name and email address | Google's servers in the United States and other countries |
| Google (Sheets) | Our team's follow-up of "Book a demo" and "Register your interest" requests | Name, mobile number, city, type of business and interest | Google's servers in the United States and other countries |
| Sentry | Error monitoring | The technical details of the fault, and the user's and the shop's numbers as identifiers. No names, mobile numbers, measurements or IP address | Germany |
| Upstash | Limiting repeated requests to protect the platform | The IP address, for minutes | Japan (Tokyo) |
| The active artificial intelligence provider: OpenAI, Anthropic, Google or Groq | The smart assistant, only if the shop owner turned it on and when it is used | Your question and what is needed of your shop's data to answer it | The United States |
| OpenStreetMap | The map when setting the shop's location | The address you search for and the coordinates you choose | Europe |
| The Zakat, Tax and Customs Authority | E-invoicing | The tax invoices of a connected shop | Inside the Kingdom |

- **Voice input and the camera:** they work only when you press their button and allow the browser. Speech is turned into text by the browser's own service, and the audio may be sent to the browser's provider.
- **WhatsApp:** when you press "Send by WhatsApp", the WhatsApp application opens on your device, and the sending is done by you.

### Transferring data outside the Kingdom
The providers of the database and the hosting work outside the Kingdom of Saudi Arabia, so your data is stored and processed in the countries named in the table above. We transfer it for one purpose: performing our agreement with you and providing the service you subscribed to. In doing so we commit to the following:

- We transfer only the minimum needed to run the service.
- The transfer follows the safeguards required by the Personal Data Protection Law and the regulation on transferring data outside the Kingdom: between us and the providers of the database, the hosting, the error monitoring and the protection there are data processing agreements, with the standard contractual clauses issued by the Saudi Data and Artificial Intelligence Authority attached to them, which bind them to confidentiality, to protecting the data, and to not using it for anything other than providing their service to us.
- We assessed the risks of this transfer in writing, and we review the assessment once a year and whenever a provider changes.
- We tell you before adding a new provider that processes your data, or changing the country of processing.
- If the competent authority requires that data be stored inside the Kingdom, we comply within the period it sets and tell you.

### How long we keep data, and its destruction
- **The shop's data:** for as long as the subscription or the trial lasts.
- **After the subscription or the trial ends without renewal:** the account is locked, and the data stays for 90 days during which you can export it or renew the subscription. After that we delete it permanently within 30 days. You can ask for the deletion before that.
- **The shop's tax invoices:** the shop is the one the law requires to keep them. Export them before the period ends.
- **Our financial records** (your subscription receipts and the proofs of transfer): ten years, even after the account is closed, because the laws require us to keep them.
- ${LEAD_RETENTION_PARAGRAPH.en}
- ${TRIAL_IDENTITY_PARAGRAPH.en}
- **Error logs:** no longer than 90 days.
- **Use of the smart assistant:** numbers only (messages, tokens, time and cost), without the text of the question or the reply, for 13 months.
- **Questions the assistant could not answer:** we keep the question and the assistant's reply, with numbers, phones and emails hidden, to improve the assistant, and wipe their text after 90 days.
- **The local copy on your device** (for working without the internet): it stays on the device until you sign out or clear the browser's data.

### Your rights
You have the right to know what data of yours we hold, to get a copy of it in a readable format, to correct it, to ask for its deletion, and to withdraw your consent to whatever was based on consent, subject to what the laws require to be kept. Withdrawing consent does not affect what was done before it.

Send your request to ${B.email} from your account's email address. We reply within 30 days, and may extend that by another 30 days if the request is complex, telling you the reason. The request is free of charge.

You also have the right to complain to the Saudi Data and Artificial Intelligence Authority (SDAIA).

### Security and incidents
We keep each shop's data apart from every other shop's, we encrypt the connection, we store passwords and codes hashed, we limit each employee's permissions to their role, and we record sensitive operations. No system is perfectly protected.

If an incident affects your data, we notify the competent authority within 72 hours of learning of it, and we tell you without delay what happened, what we did, and what we advise you to do. If the incident affects the data of your shop's customers, we tell you so that you can do what you owe them, and we help you with it.

### Children
The platform is for business owners and their staff, and is not directed at anyone under 18. If the shop records a minor's measurements (children's garments, for example), that data is given to the shop by the minor's guardian, and the shop is responsible for it.

### Changes
If we change this policy materially, we tell you inside the system and by email 30 days before it takes effect, and we ask for your agreement to the new version where that is required.
`;
