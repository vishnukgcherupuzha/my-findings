// What to do about a scam link in the UK. Every line was checked against the source named beside it on 22 December 2026.
// The full record, with what each page says, is in docs/tasks/2026-12-22-veilmend-expansion/handoff/D.md.
// These are the only real links the tool shows. Text in [square brackets] becomes the link, in the order of `links`.

/** @typedef {{ text: string, links?: string[] }} Step */
/** @type {{ id: string, title: string, steps: Step[] }[]} */
export const ADVICE = [
  {
    id: "before", title: "Before you click",
    steps: [
      { text: "Leave the link alone and reach the organisation yourself: type its address, use its app, or call a number from its official website, a statement or your bank card.", links: [] }, // NCSC spot-scams
      { text: "Suspicious text? [Forward it to 7726]. It's free and tells your mobile provider.", links: ["https://www.ofcom.org.uk/phones-and-broadband/scam-calls-and-messages/what-to-do-about-a-scam-call-text-or-message"] },
      { text: "Suspicious email? [Forward it to report@phishing.gov.uk]. You can also [report a website] to the National Cyber Security Centre.", links: ["https://www.ncsc.gov.uk/collection/phishing-scams/report-scam-email", "https://www.ncsc.gov.uk/section/about-this-website/report-scam-website"] },
      { text: "Pretending to be HMRC? [Send texts to 60599 or emails to phishing@hmrc.gov.uk]. Network charges apply to the texts.", links: ["https://www.gov.uk/guidance/identify-hmrc-related-scam-phone-calls-emails-and-text-messages"] },
    ],
  },
  {
    id: "clicked", title: "If you already clicked",
    steps: [
      { text: "Close the page. Don't type anything into it or download anything from it." },
      { text: "If something was installed, or you're not sure, [run a full antivirus scan] and let it clean up what it finds.", links: ["https://www.ncsc.gov.uk/collection/phishing-scams/what-to-do"] },
      { text: "Work phone or laptop? Tell your IT department straight away." }, // NCSC what-to-do
    ],
  },
  {
    id: "details", title: "If you gave details",
    steps: [
      { text: "Bank or card details: contact your bank now. [Calling 159] connects you to most UK banks; it often costs the same as a national rate call.", links: ["https://stopscamsuk.org.uk/159"] },
      { text: "A password: [change it], and change it anywhere else you used it. Turn on two-step login where you can.", links: ["https://www.citizensadvice.org.uk/consumer/scams/what-to-do-if-youve-been-scammed/"] },
      { text: "Watch your statements for payments you don't recognise, and your credit report for applications you didn't make." }, // Citizens Advice, same page
    ],
  },
  {
    id: "paid", title: "If you paid",
    steps: [
      { text: "Contact your bank straight away, on 159 or the number on your card. Ask them to stop the payment and how to claim it back." },
      { text: "England, Wales or Northern Ireland: tell [Report Fraud], which replaced Action Fraud, online or on 0300 123 2040.", links: ["https://www.reportfraud.police.uk/"] },
      { text: "Scotland: call [Police Scotland] on 101.", links: ["https://www.scotland.police.uk/advice/scams-and-frauds/"] },
      { text: "Paid by UK bank transfer? [Most people are covered up to £85,000] if they report it within 13 months. The bank may keep back up to £100.", links: ["https://www.psr.org.uk/information-for-consumers/app-fraud-reimbursement-protections/"] },
      { text: "Paid by card, PayPal or Direct Debit? [Citizens Advice explains each one].", links: ["https://www.citizensadvice.org.uk/consumer/scams/check-if-you-can-get-your-money-back-after-a-scam/"] },
      { text: "In danger or feeling threatened? Call 999." },
    ],
  },
];
