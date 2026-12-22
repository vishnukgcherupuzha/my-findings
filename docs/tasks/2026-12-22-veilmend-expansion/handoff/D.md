# Agent D: scam-link-checker

## What works
- Paste a link, a whole message, or a QR picture (open, drop or paste). Every link is found, up to 50, in the first 50,000 characters; the page says when it stopped.
- Shows the registrable name large, the full address as plain text, the xn-- form when there is one, and hidden characters as `[hidden]`.
- Checks: lookalike letters, mixed alphabets, digit swaps, misspelt brands, brand names in other domains, real addresses used as subdomains, "@", IPs (decimal, hex, octal, IPv6), ports, short links, destinations inside links (%-coded, base64, nested to 3 levels), data:/javascript:, hidden and right-to-left characters, backslashes, over-long names.
- Three results only. "This does not mean the link is safe." always comes with "No warning signs found".
- No checked link is put in any attribute; the browser tests check every attribute, request, popup, storage and console.

## What doesn't
- Can't see a scam with an ordinary name and no brand, a hacked real site, or a brand named only in the path (`deals.example/royalmail`).
- Short links are never looked up, so every one gets "Some warning signs".
- Real company addresses that aren't on our short list get "Some" if they contain the brand (google.de, sainsburysbank.co.uk, aboutamazon.co.uk). The text says it could be theirs.
- Email addresses aren't checked. A bare file-like name (`notes.md`, `invoice.zip`) is read as a file.
- Pasting a picture of a code is tested in Chromium only; Playwright can't build that paste in Firefox or WebKit. Opening a picture is tested in all four.

## Detection numbers
The same person wrote the rules and both link sets, so these show the rules do what was intended, not how many real scams they'd catch. No live scam links were used.

| Set | Tricks missed | False alarms |
|---|---|---|
| Tuning set | 0 of 70 (16 get only "Some") | 0 of 74 |
| Held-out set, first run (written before the rules) | 4 of 50 | 1 of 50 |
| Held-out set, after fixes prompted by it | 2 of 50 | 0 of 50 |

The first-run misses: hallifax, a backslash link, and two written as expected misses (no brand; brand only in the path). The backslash one was partly my wrong label: browsers open the first name in it. It is now a sign of its own. The first-run false alarm was visasupport.org; Visa is no longer on the brand list, because the word is mostly about travel.

**Independent false-alarm check:** names from the Tranco list of popular sites (tranco-list.eu, 22 Dec 2026), as text only. The list isn't clean: some flagged names really are copycats (goog1e3261.com), so these are flag rates, not exact false-alarm rates.

| Tranco names | Strong | Some |
|---|---|---|
| Ranks 1 to 50,000 (used for tuning) | 14 | 568 (1.1%) |
| Ranks 50,001 to 250,000 | 23 | 465 (0.23%) |
| First 20,000 .uk names (used for tuning) | 0 | 39 (0.2%) |
| Remaining 16,438 .uk names | 0 | 14 (0.09%) |

After first seeing ranks 50,001 to 250,000 I made one small fix (international endings) and added NHS and Barclaycard addresses; it moved "Some" from 469 to 465.
Most of the "Some" are the brands' own foreign or technical addresses.

**Speed:** worst case found with 50,000 characters of hostile text took under 100 ms on a busy machine. Testing found and fixed a 12-second stall on long runs of brackets. 20,000 random strings: no errors.

## Shared changes wanted
1. **Licences page:** add "Unicode confusables data (part of confusables.txt 18.0.0), © 1991-2026 Unicode, Inc., Unicode License V3". The licence asks for its full notice with the data or its documentation. The text is in `src/lib/privacy/links/UNICODE-LICENSE.txt`, but the build strips comments, so the page should print or link it. Source: https://www.unicode.org/license.txt
2. **`src/tools.js`:** `steps`, `features` and `keywords` are empty, so "How it works" shows a bare heading. Agent F has the facts below.
3. **FAQ:** the automatic "Is it free?" and "Is anything uploaded?" answers are fine here. Please don't add anything saying the tool tells you a link is safe.

## Facts for the page copy
- Limits: 50,000 characters, 50 links. QR pictures: the shared opener accepts JPG, PNG, WebP, HEIC and others up to 200 MB; only PNG is tested here. Several codes in one picture work.
- 104 brands on the list. Public Suffix List through tldts 7.6.10, unchanged, private endings included, so `someone.github.io` is its own site.
- Script size: 135 KB compressed. The QR reader loads only when a picture is opened.
- Never say safe, verified, legit, or "detects all scams".

## UK sources, checked 22 December 2026
| Source | What it says |
|---|---|
| https://www.ncsc.gov.uk/collection/phishing-scams/spot-scams | In doubt, contact the organisation directly with details from its official website, a statement or card, not from the message |
| https://www.ncsc.gov.uk/collection/phishing-scams/report-scam-email | Forward to report@phishing.gov.uk. Lost money or hacked: Report Fraud or 0300 123 2040 (England, Wales, NI); Police Scotland on 101 |
| https://www.ncsc.gov.uk/collection/phishing-scams/report-scam-text-message | Forward to 7726, free; the provider can investigate and block the sender |
| https://www.ncsc.gov.uk/collection/phishing-scams/report-scam-website | Free reporting form at https://www.ncsc.gov.uk/section/about-this-website/report-scam-website |
| https://www.ncsc.gov.uk/collection/phishing-scams/what-to-do | Bank details: contact bank. Password: change it wherever it's used. Clicked or installed: full antivirus scan. Work device: tell IT. Lost money: bank, then Report Fraud or Police Scotland |
| https://www.ofcom.org.uk/phones-and-broadband/scam-calls-and-messages/what-to-do-about-a-scam-call-text-or-message | 7726 is free and alerts your provider. Read at its older address, which redirects here |
| https://www.gov.uk/report-suspicious-emails-websites-phishing | Same routes: report@phishing.gov.uk, 7726, Report Fraud on 0300 123 2040, Police Scotland |
| https://www.gov.uk/guidance/identify-hmrc-related-scam-phone-calls-emails-and-text-messages | HMRC scams: text 60599 (network charges apply) or phishing@hmrc.gov.uk |
| https://www.gov.uk/government/news/report-fraud-new-service-from-city-of-london-police | From 4 December 2025 Report Fraud replaces Action Fraud; the number is unchanged |
| https://www.citizensadvice.org.uk/consumer/scams/reporting-a-scam/ | Report Fraud: 0300 123 2040, Monday to Friday, 8am to 8pm |
| https://www.citizensadvice.org.uk/consumer/scams/what-to-do-if-youve-been-scammed/ | Contact the bank, change passwords, two-factor, watch statements and credit report; 999 if threatened |
| https://www.citizensadvice.org.uk/consumer/scams/check-if-you-can-get-your-money-back-after-a-scam/ | Card, PayPal, bank transfer and Direct Debit routes |
| https://www.psr.org.uk/information-for-consumers/app-fraud-reimbursement-protections/ | Bank transfer fraud: up to £85,000, report within 13 months, optional £100 excess. Not covered: gross negligence, credit unions |
| https://stopscamsuk.org.uk/159 and https://stopscamsuk.org.uk/campaign/get-help-now/ | 159 reaches banks with over 99% of UK retail current accounts; often the same cost as a national rate call |
| https://www.scotland.police.uk/contact-us/ | 101 to report a crime that isn't an emergency, 999 for danger. A November 2026 news page says to call 101 if you may be a scam victim |

Not confirmed at the source: **reportfraud.police.uk refuses automated requests (403)**, so I never read it. Its address, number and coverage come from NCSC, GOV.UK and Citizens Advice. Please open that link by hand once.

Left out: Citizens Advice's helpline number (not on the pages read). Advice Direct Scotland (0808 164 6000) is confirmed at https://www.consumeradvice.scot/ but isn't in the tool, to keep the steps short.

## Brand addresses, checked 22 December 2026
Each home page was requested once. "Title" means it answered under that brand's title. "Search" means it refuses automated requests, and its own pages were found by a search limited to that domain. "Other" is explained on its own line.

- **Title** (97): gov.uk, nhs.uk, nhs.scot, nhs.wales, nhsinform.scot, postoffice.co.uk, evri.com, dpd.co.uk, dpdlocal.co.uk, dpdgroup.co.uk, fedex.com, yodel.co.uk, inpost.co.uk, barclays.co.uk, barclaycard.co.uk, home.barclays, hsbc.co.uk, hsbc.com, lloydsbank.com, halifax.co.uk, bankofscotland.co.uk, natwest.com, rbs.co.uk, ulsterbank.co.uk, santander.co.uk, santander.com, nationwide.co.uk, tsb.co.uk, monzo.com, starlingbank.com, chase.co.uk, chase.com, firstdirect.com, co-operativebank.co.uk, metrobankonline.co.uk, virginmoney.com, bankofirelanduk.com, danskebank.co.uk, klarna.com, clearpay.co.uk, wise.com, americanexpress.com, experian.co.uk, apple.com, icloud.com, live.com, office.com, cloud.microsoft, outlook.com, google.com, google.co.uk, youtube.com, facebook.com, instagram.com, whatsapp.com, tiktok.com, linkedin.com, snapchat.com, telegram.org, dropbox.com, docusign.com, steampowered.com, roblox.com, netflix.com, disneyplus.com, spotify.com, bt.com, ee.co.uk, o2.co.uk, vodafone.co.uk, three.co.uk, sky.com, virginmedia.com, talktalk.co.uk, giffgaff.com, britishgas.co.uk, octopus.energy, edfenergy.com, eonnext.com, ovoenergy.com, ovo.com, vinted.co.uk, vinted.com, gumtree.com, morrisons.com, lidl.co.uk, johnlewis.com, marksandspencer.com, airbnb.co.uk, airbnb.com, thetrainline.com, trainline.com, ticketmaster.co.uk, easyjet.com, ryanair.com, britishairways.com, deliveroo.co.uk
- **Other**: revolut.com, ebay.co.uk, ebay.com and asda.com answered with a block page carrying their own name; paypal.co.uk sent on to paypal.com; gmail.com to accounts.google.com; microsoftonline.com is the sign-in office.com uses; microsoft.com blocked the request, but onedrive.com sends visitors there.
- **Via reportfraud.police.uk, named by NCSC and GOV.UK** (1): police.uk
- **Search** (16): royalmail.com, dhl.com, ups.com, lloydsbank.co.uk, halifax-online.co.uk, paypal.com, coinbase.com, binance.com, argos.co.uk, tesco.com, sainsburys.co.uk, waitrose.com, boots.com, currys.co.uk, booking.com, uber.com
- **Search, added later**: tvlicensing.co.uk, parcelforce.com, nhs.net, amazon.co.uk, amazon.com, amazon.de
- **Left out, not confirmed**: amazon.ie, nwolb.com, rbsdigital.com, sainsburysbank.co.uk, octopusenergy.com, Aldi, ScottishPower, Just Eat, Mastercard, Adobe, MoneySavingExpert

## Checks (22 December 2026)
- Lint: passes, no warnings in my files. Typecheck: 0 errors. Build: passes.
- Unit tests: 893 of 894 pass. The one failure is `tool-icons.test.js`, for the other agents' six icons.
- Browser tests (`scam-link-checker` and `veilmend-policy`): desktop 15, mobile 15, Firefox 14, WebKit 14 passed; 1 skipped in each of Firefox and WebKit (pasting a picture). No failures.
- Looked at in light and dark at 390 px and 1440 px.
