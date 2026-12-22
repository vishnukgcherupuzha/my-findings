# Handoff F: page copy and guide

- **Done:** registry copy for all 7 tools (section 2), the guide `src/content/articles/send-copy-of-id-safely.mdx`, wording changes for shared files (section 3).
- **Not done:** guide screenshot (needs the finished tool), and every `[CHECK]` below.
- Research and official pages were read on 22 December 2026.

## 0. Decide or fix first
1. **Release order.** The guide ships in release 1 but `encrypt-file` in release 3. The guide only links to it once it is `live` in `src/tools.js`, so nothing breaks.
2. **"Is X free?" answer is wrong for some tools.** `toolFaq()` adds "no watermark" to every tool. The ID photo protector exists to add one, and it makes no sense for passwords. In `src/tools.js`, change the generic answer for `t.category === "privacy"` to: `Yes. ${t.name} is free to use with no sign up and no limits on how often you use it.`
3. **"Step-by-step guide with screenshots"** (`ToolAbout.astro`) is untrue for this guide until a screenshot is added. Add one, or drop "with screenshots" when the guide has none.
4. **Scam link checker title.** The working title said "See Where a Link Really Goes". The tool makes no lookups, so it can't know where a short link ends up. New title: "See the Real Website Name".
5. **Guide title** uses sentence case, like every other article.

## 1. Search research
Method: web search result pages for each tool, plus the official pages listed in section 5. The search tool returns US-based results, so UK rankings weren't seen directly. **No search volumes were available, so none are given.**

| Page | Observed in results | My judgement: the one intent |
|---|---|---|
| password-generator | Bitwarden, Proton, Proofpoint and SSH pages. "Strong", "random" and "passphrase" are common words, and some sites have separate password and passphrase pages. NCSC "three random words" pages rank for UK advice | Make one now. One page covers both modes, so they don't compete |
| encrypt-file | "Encrypt a file with a password", "online", "no upload". Some similar tools do upload the file. Advice to send the password another way is common | Lock any file. `protect-pdf` keeps the PDF intent |
| protect-id-photo | Vendor guides on sending ID to a landlord, forum threads on emailing passport copies, GOV.UK right to rent pages. No UK official page on watermarks was found | Mark a copy of my ID for one recipient |
| scam-link-checker | Get Safe Online with Cifas, ESET, Avast, F-Secure and Malwarebytes, with "Is this link safe?" headings. These look links up. Which? and NCSC cover delivery texts | See who a link belongs to without opening it. We can't win or honestly target "is it safe" |
| file-hash-checker | "File checksum", "hash checker", "SHA-256", "MD5", "compare", "verify download", "in your browser" | Check that a download matches |
| 2fa-code-generator | "TOTP generator", "2FA code generator", "secret key". Articles question whether such sites send the key away. Clock problems dominate "invalid code" results | Get a code from a key I hold |
| jwt-decoder | Many posts on whether it is safe to paste a token online, and "decode is not verify" | Read a token privately |

**Questions seen in results and used in FAQs:** is it safe to email a passport copy; should I cover the passport number; which hash to use; why is my code invalid; is decoding verifying; what if I forget the password.

**Overlap check**
| New page | Nearest existing page | Result |
|---|---|---|
| protect-id-photo | `watermark-image` | Different need: protect my own photos against copying. The new FAQ points there. Avoid "watermark photos" in the new copy |
| protect-id-photo | `screenshot-scrubber`, `redact-pdf` | Some shared features. The new copy stays on ID documents and the recipient stamp |
| protect-id-photo | the guide | Tool page is "do it", the guide is "should I, and what are the rules". Each links to the other |
| encrypt-file | `protect-pdf`, `unlock-pdf`, how-to-password-protect-a-pdf | Closest overlap. The FAQ sends PDF users to Protect PDF. Don't add "password protect PDF" to this page |
| jwt-decoder | `secret-checker` | Finding tokens and reading one are different. Linked both ways |
| password-generator, scam-link-checker, file-hash-checker, 2fa-code-generator | none | No overlap found |
| protect-id-photo | `passport-photo-maker`, `remove-photo-metadata` | Different need. No change |

## 2. Registry entries for `src/tools.js`
Replace the 7 working entries with these. `// [CHECK]` marks a line to compare with the finished tool. Every tool answers its own upload question, so the generic one isn't repeated.

```js
  // [CHECK] marks a line to compare with the finished tool. Remove the comment once checked.
  {
    slug: "password-generator", category: "privacy", status: "live",
    related: ["encrypt-file", "secret-checker", "2fa-code-generator", "file-hash-checker"],
    icon: "dices",
    name: "Password generator",
    h1: "Password and passphrase generator",
    title: "Password and Passphrase Generator, Free",
    description: "Make a strong random password, or a passphrase of random words that's easier to type. It's made in your browser and never saved or sent. Free, no sign up.",
    blurb: "Make a random password, or a passphrase of random words that's easier to type and remember.",
    promise: "Choose random characters or random words, see how strong the result is, then copy it into your password manager.",
    tag: "New",
    keywords: ["password generator", "strong password generator", "random password generator", "passphrase generator", "random word password", "password generator uk"],
    features: [
      "Random passwords or random-word passphrases",
      "Choose the length and the types of character", // [CHECK] options offered
      "Words picked from a list of 7,776", // [CHECK] full EFF list is used
      "Strength worked out from how it was made, not guessed from how it looks",
      "No made-up \"time to crack\" claims",
    ],
    steps: [
      "Choose a password or a passphrase.",
      "Set the length, or the number of words.", // [CHECK] labels
      "Copy it straight into your password manager or the sign-up form.",
    ],
    limits: [
      "It doesn't remember anything. If you close the page before you save the password, it's gone.",
      "It can't check whether a password you already use has been leaked.",
      "Once you copy a password, other apps on your device may be able to read the clipboard.",
      "A strong password doesn't help if you type it into a fake website.",
    ],
    faq: [
      ["Should I use a password or a passphrase?", "Use a random password when a password manager will fill it in for you. Use a passphrase when you have to remember it or type it, such as for your computer or the password manager itself."],
      ["Are three random words enough?", "The UK's National Cyber Security Centre suggests three random words for everyday accounts. Use more for something that can be guessed at offline, such as a locked file or a password manager. Six words picked at random from a list of 7,776 give about 77 bits of strength."],
      ["Are the passwords random?", "Yes. Every character and word is picked with your browser's secure random number generator, and each one has an equal chance. Words you pick yourself are much easier to guess."],
      ["Is my password saved or sent anywhere?", "No. It's made inside this page and isn't stored, so we never see it and can't get it back for you. Save it in a password manager before you leave."],
      ["Do I need a different password for every account?", "Yes. If one site is breached, people try the same email and password on others. A password manager remembers them all, so you don't have to."],
      ["Can I use it on my phone?", "Yes. It works in the browser on iPhone, Android, Windows and Mac, with nothing to install."], // [CHECK] tested browsers
    ],
  },
  {
    slug: "encrypt-file", category: "privacy", status: "live",
    related: ["password-generator", "file-hash-checker", "protect-pdf", "protect-id-photo"],
    icon: "file-key",
    name: "Encrypt a file",
    h1: "Encrypt a file with a password",
    title: "Encrypt a File with a Password, No Upload",
    description: "Lock any file with a password before you email or store it, or open one you locked earlier. It's encrypted in your browser, not on a server. Free, no sign up.",
    blurb: "Lock any type of file with a password before you email or store it, or open one you locked earlier.",
    promise: "Choose a file and a password, and get a locked copy. Open it here again, or with any app that reads the age format.",
    tag: "New",
    keywords: ["encrypt file with password", "password protect a file", "encrypt file online", "decrypt file online", "lock a file with a password", "age encryption online"],
    features: [
      "Works with any type of file",
      "Uses the open age format, so you aren't tied to this site",
      "Tells you if the locked file has been changed or cut short",
      "Opens locked files as well as making them",
      "Shows progress, and you can stop at any time", // [CHECK] cancel button
    ],
    steps: [
      "Choose a file to lock, or a locked file to open.", // [CHECK] labels, .age extension
      "Type a strong password. Keep a copy of it somewhere safe.",
      "Download the result, and share the password a different way from the file.",
    ],
    limits: [
      // [CHECK] Add the tested size limit first, for example: "Files up to <size> in <browser>, and <size> on iPhone. Bigger files are refused."
      "A lost password can't be recovered, by us or by anyone else.",
      "It makes a locked copy. The original file stays on your device until you delete it.",
      "The file's name and size aren't hidden. Rename the file first if the name gives something away.",
      "It locks one file at a time. To lock a folder, zip it first.", // [CHECK]
      "The person you send it to needs this page or an app that opens age files.",
    ],
    faq: [
      ["How do I password protect a file before I email it?", "Lock the file here, then attach the locked copy to your email. Send the password another way, such as a phone call or a text. If both are in the same inbox, anyone who gets in has both."],
      ["What if I forget the file's password?", "The file can't be opened. There's no reset link and no back door. Keep the password in a password manager, and keep the original until you've opened the locked copy once to test it."],
      ["Which encryption does it use?", "It uses age, an open file format. Your password is turned into a key with scrypt, which makes each guess slow, and the file is encrypted with ChaCha20-Poly1305. We haven't found an independent audit of the age library this page uses."],
      ["Can I open the file without this website?", "Yes. Any app that supports password-locked age files can open it, including the free age command-line tool. That way you can still open your files if this site is ever offline."],
      ["Should I use this or Protect PDF?", "Use Protect PDF if the file is a PDF and the other person just wants to open it in a normal PDF reader. Use this for any other type of file, or when both of you are happy to use an age app or this page."],
      ["Why won't my locked file open?", "Either the password is wrong or the file was damaged or changed. The page can't tell which. Check for capital letters and extra spaces, then download the locked file again and retry."],
      ["Is my file uploaded to encrypt it?", "No. The file is read and locked by your own browser, and the page is blocked from contacting other sites. We never receive the file, its name or the password."],
      ["Does it work on a phone?", "Yes, in a current browser. A phone has less memory than a computer, so use a computer for very large files."], // [CHECK] phones tested
    ],
  },
  {
    slug: "protect-id-photo", category: "privacy", status: "live",
    guide: "/articles/send-copy-of-id-safely",
    related: ["remove-photo-metadata", "screenshot-scrubber", "encrypt-file", "redact-pdf"],
    icon: "id-card",
    name: "ID photo protector",
    h1: "Add a watermark to your ID before you send it",
    title: "Watermark Your ID Before You Send It, Free",
    description: "Stamp a passport or driving licence copy with who it's for and why, and cover the details they don't need. Works on your device. Free, no sign up, no upload.",
    blurb: "Stamp a copy of your ID with who it's for, and cover the details they don't need.",
    promise: "Add who the copy is for, why and the date, cover what they don't need, then save a flattened copy to send.",
    tag: "New",
    keywords: ["add watermark to id", "watermark passport copy", "watermark id card", "send copy of passport safely", "hide passport number", "redact driving licence photo"],
    features: [
      "Repeats the recipient, purpose and date across the document",
      "Solid covers that replace the picture underneath",
      "Suggests covers for numbers, codes and addresses, and you check each one", // [CHECK] what it suggests
      "Opens photos, iPhone HEIC and PDF scans", // [CHECK] file types and page limit
      "Saved copy has no location, camera or other hidden data",
    ],
    steps: [
      "Ask if a marked copy is accepted, then choose a photo or scan of your ID.",
      "Type who it's for, why and the date.", // [CHECK] labels
      "Check each suggested cover, and draw your own over your signature and anything else they don't need.",
      "Save the copy, open it, and check it before you send it.",
    ],
    limits: [
      "Some checks need a clear, unaltered copy. Ask before you send a marked one.",
      "A stamp can be painted or edited out. It puts people off, but it doesn't stop them.",
      "It can't find signatures reliably. You need to cover yours by hand.",
      "It can miss a number or a code, so look over the whole document.",
      "It can't take back a copy you've already sent.",
      "It only stamps and covers. It can't change the details on a document.",
    ],
    faq: [
      ["Will a landlord, bank or employer accept a watermarked ID?", "Some will and some won't, so ask first. In right to work and right to rent checks, they must keep a clear copy that can't be manually altered. If they need a clean one, offer to show the original so they can make their own copy."],
      ["What should the watermark on my ID say?", "Say who it's for, why, and the date. For example: \"Copy for Example Lettings only. Tenancy application. 22 December 2026.\" Being exact makes the copy harder to reuse somewhere else."],
      ["Which details should I cover?", "Cover only what the other person says they don't need. Common ones are the document number, address, signature and barcodes. On a passport, the two lines at the bottom of the photo page repeat your number and date of birth, so cover those too."],
      ["Can someone see what's under a cover?", "Not from the saved copy. Each cover replaces that part of the picture, and the file is saved flat, with no separate layer to move or delete. Check that the cover reaches past the edges of the text."],
      ["How is this different from a normal photo watermark?", "This page is for documents. It stamps the recipient and purpose, and helps you cover details. To put your name or logo on photos you've taken, use Picmend's Add a watermark."],
      ["Is my ID uploaded?", "No. Your ID is opened, stamped and saved in your own browser. The page can't contact other sites and loads no analytics, and the picture is cleared when you close it."],
      ["Can I do it on my phone?", "Yes. Take a photo of the document, open it here and save the marked copy. Remember to delete the first photo if you don't need it."], // [CHECK] phone tested
    ],
  },
  {
    slug: "scam-link-checker", category: "privacy", status: "live",
    related: ["screenshot-scrubber", "password-generator", "text-scrubber", "file-hash-checker"],
    icon: "link-2-off",
    name: "Scam link checker",
    h1: "Scam link checker",
    title: "Scam Link Checker: See the Real Website Name",
    description: "Paste a link, a text message or a QR code picture to see the real website name and common warning signs, without opening the link. Free, no sign up, no upload.",
    blurb: "Paste a link, message or QR code to see the real website name and any warning signs, without opening it.",
    promise: "See which website a link really belongs to, and which tricks it uses, before you decide whether to open it.",
    tag: "New",
    keywords: ["scam link checker", "check if a link is a scam", "is this link a scam", "phishing link checker", "check a link without opening it", "qr code scam checker"],
    features: [
      "Picks out the real website name from a long link",
      "Spots lookalike letters, hidden characters and borrowed brand names", // [CHECK] checks built
      "Reads links in a pasted message or a QR code picture",
      "Never opens the link, and shows it as plain text you can't tap",
      "Explains each warning in plain words",
    ],
    steps: [
      "Copy the link or message without opening it, or choose a picture of the QR code.", // [CHECK] QR input
      "Paste it here and read the real website name.",
      "Check the warning signs. If you're unsure, go to the company's own website or app instead.",
    ],
    limits: [
      "It can't tell you a link is safe. No warning signs doesn't mean no risk.",
      "It doesn't look the site up in a list of reported scams.",
      "It can't see where a short link, such as bit.ly, ends up.",
      "It can't spot a genuine website that has been hacked, or a new scam site with an ordinary name.",
      "Its list of brand names is limited, so it won't know every company.", // [CHECK] brand list
    ],
    faq: [
      ["How can I tell if a link is a scam?", "Look at the end of the name just before the first single slash. That is the real website. In \"royalmail.example.com/track\" the website is example.com, not Royal Mail. Also be wary of a message that rushes you or asks for a small payment."],
      ["Can it tell me that a link is safe?", "No, and it never will. It only reports what it can see in the link itself. A scam site can have a clean-looking address, so don't enter details if the message was unexpected."],
      ["Why doesn't it check a database of scam sites?", "That would mean sending your link to someone else. For a lookup, try Get Safe Online's Check a Website or a security company's link checker. They work in a different way, so it can help to use both."],
      ["Can it check a shortened link or QR code?", "It can read a QR code and show the link inside. It can't follow a short link, because that would mean opening it. Treat a short link in an unexpected message as a warning sign."],
      ["What should I do with a scam text or email in the UK?", "Forward a text to 7726, which is free. Forward an email to report@phishing.gov.uk. Then delete it. If you've lost money or shared bank details, call your bank straight away."],
      ["I've already opened the link. What now?", "Close the page and don't type anything. If you entered a password, change it everywhere you use it. If you entered card or bank details, contact your bank now, using the number on your card."],
      ["Is the link I paste sent anywhere?", "No. The link is checked by code inside the page. It isn't opened, looked up or passed to us, and the site it points to won't know you checked."],
      ["How do I copy a link on my phone without opening it?", "Press and hold the link until a menu appears, then choose Copy. If you're worried about tapping it by accident, copy the whole message instead and paste that here."],
    ],
  },
  {
    slug: "file-hash-checker", category: "privacy", status: "live",
    related: ["encrypt-file", "password-generator", "secret-checker", "scam-link-checker"],
    icon: "hash",
    name: "File hash checker",
    h1: "File hash checker",
    title: "File Hash Checker: SHA-256, SHA-512 and MD5",
    description: "Get a file's SHA-256, SHA-512, SHA-1 or MD5 checksum and compare it with the one the publisher gives. The file is read in your browser, with no upload. Free.",
    blurb: "Get a file's SHA-256, SHA-512, SHA-1 or MD5 checksum and compare it with the one you were given.",
    promise: "Choose a file, paste the checksum from the publisher, and see at once whether they match.",
    tag: "New",
    keywords: ["file hash checker", "sha256 checksum", "md5 checksum", "verify file checksum", "check sha256 of a file", "checksum calculator"],
    features: [
      "SHA-256, SHA-512, SHA-1 and MD5", // [CHECK] list, and whether all run at once
      "Paste a checksum and get a clear match or no match",
      "Ignores capitals and extra spaces in the pasted checksum", // [CHECK]
      "Reads big files in small pieces, with progress",
      "Copy any result",
    ],
    steps: [
      "Choose the file you downloaded.",
      "Paste the checksum from the publisher's own website.",
      "Look for a match. If there isn't one, delete the file and download it again.",
    ],
    limits: [
      // [CHECK] Add the largest size tested, for example: "Tested with files up to <size>. Bigger files may be slow or fail."
      "It isn't a virus scanner. A matching checksum doesn't mean a file is harmless.",
      "It can't tell you whether the checksum came from an honest source.",
      "It doesn't check digital signatures, such as a .sig or .asc file.",
    ],
    faq: [
      ["What is a file hash or checksum?", "It's a short code worked out from everything in a file. If even one byte changes, the code changes. Two copies with the same SHA-256 are the same file for all practical purposes."],
      ["What does it mean if the hashes don't match?", "Your file isn't the one the checksum was made for. The download may have been cut short, you may have a different version, or it may have been changed. Don't open it. Download it again from the publisher."],
      ["Should I use SHA-256 or MD5?", "Use SHA-256 or SHA-512 when you can. MD5 and SHA-1 are fine for spotting a broken download, but people can make two different files with the same code. Don't rely on them against tampering."],
      ["Where should I get the checksum from?", "From the publisher's official website, over https. If the file and the checksum came from the same unofficial page, someone who changed one could change both."],
      ["Can I check a file without a website?", "Yes. On Windows, run \"certutil -hashfile yourfile SHA256\" in Command Prompt. On a Mac, run \"shasum -a 256 yourfile\" in Terminal. The result should be the same as here."],
      ["Does my file get uploaded to be checked?", "No. Your browser opens the file from your own disk and does the sums there. Only the short code is shown, and nothing is kept when you close the page."],
    ],
  },
  {
    slug: "2fa-code-generator", category: "privacy", status: "live",
    related: ["password-generator", "jwt-decoder", "secret-checker", "encrypt-file"],
    icon: "timer",
    name: "2FA code generator",
    h1: "2FA code generator",
    title: "2FA Code Generator: TOTP From a Secret or QR",
    description: "Turn a 2FA setup key or QR code into the current 6 or 8 digit login code, for testing or getting back in. Your key stays in this page. Free, no sign up.",
    blurb: "Turn a setup key or QR code into the current 6 or 8 digit login code, for testing or getting back in.",
    promise: "Paste a setup key or open its QR code to see the current code and how long it lasts.",
    tag: "New",
    keywords: ["2fa code generator", "totp generator", "totp code from secret key", "authenticator code generator", "2fa qr code reader", "test totp"],
    features: [
      "Reads a setup key, an otpauth link or a QR code picture", // [CHECK] inputs
      "6 or 8 digit codes with a countdown",
      "Works with standard time-based codes (TOTP, RFC 6238)", // [CHECK] SHA-256 and SHA-512, periods
      "Setup key hidden by default and cleared when you close the page",
    ],
    steps: [
      "Paste the setup key, or choose a picture of the QR code.", // [CHECK] labels
      "Check the account name, then read the current code.", // [CHECK] account name shown
      "Use the code before the countdown ends, then close the page.",
    ],
    limits: [
      "It isn't an authenticator app. It keeps nothing, so you need the setup key each time.",
      "It can't recover an account if you've lost the setup key.",
      "It can't make codes that a service sends by text or email.",
      "Codes will be wrong if your device's clock is wrong.",
      "It doesn't make counter-based codes (HOTP).", // [CHECK]
    ],
    faq: [
      ["Should I use this instead of an authenticator app?", "No. For everyday logins, use an authenticator app on your phone or a hardware key. If your password and your codes are on the same device, someone who gets into it may have both. This page is for testing, or for when your usual app isn't to hand."],
      ["Where do I find my 2FA setup key?", "It's shown when you first turn on two-step login, often under \"Can't scan the QR code?\". It's a string of letters and numbers. Most services won't show it again, so you may have to turn 2FA off and on to get a new one."],
      ["Why is my 2FA code not working?", "The usual cause is the clock. Codes change every 30 seconds on most services, so turn on automatic date and time on your device. If it still fails, check you have the newest setup key for that account."],
      ["Can someone else use my setup key?", "Yes. Anyone who has it can make your codes at any time, so treat it like a password. If you think someone has seen it, set up 2FA again to get a new key."],
      ["Is my setup key saved?", "No. The key is held in the page's memory while it's open, then cleared. It isn't written to your browser's storage or sent to us, so there's nothing here to come back to."],
      ["I've lost my phone. Can this get me back in?", "Only if you saved the setup key or the QR code. If you didn't, use the backup codes the service gave you, or its account recovery page."],
    ],
  },
  {
    slug: "jwt-decoder", category: "privacy", status: "live",
    related: ["secret-checker", "2fa-code-generator", "text-scrubber", "file-hash-checker"],
    icon: "braces",
    name: "JWT decoder",
    h1: "JWT decoder",
    title: "JWT Decoder: Read a Token on Your Device",
    description: "Paste a JSON Web Token to read its header and claims, with the dates in plain words. It's decoded in your browser, not verified. Free, no sign up, no upload.",
    blurb: "Read the header and claims inside a JSON Web Token, with its dates in plain words. Decoding is not verifying.",
    promise: "Paste a token to read its header, claims and expiry date. It shows what the token says, not whether it's genuine.",
    tag: "New",
    keywords: ["jwt decoder", "decode jwt", "jwt decoder online", "json web token decoder", "read jwt token", "jwt expiry checker"],
    features: [
      "Header and payload as readable JSON",
      "Issued, not-before and expiry times in plain words", // [CHECK] claims covered
      "\"Not verified\" always in view",
      "Token contents shown as plain text, never run as code",
      "Clear message when a token is cut short or badly formed", // [CHECK]
    ],
    steps: [
      "Paste the token.", // [CHECK] whether a "Bearer " prefix is accepted
      "Read the header, the claims and the dates.",
      "Check the signature in your own code or server before you trust any of it.",
    ],
    limits: [
      "It doesn't check the signature, so a fake token looks the same as a real one.",
      "It can't read encrypted tokens (JWE).", // [CHECK]
      "It can't create, edit or sign tokens.",
      "It can't tell you whether a token has been revoked.",
    ],
    faq: [
      ["Is decoding a JWT the same as verifying it?", "No. Decoding only turns the text back into readable JSON, and anyone can do that. Verifying checks the signature with the right key, which proves who made the token and that it hasn't been changed."],
      ["Is a JWT encrypted?", "Usually not. Most are signed but readable by anyone who has them, so don't put passwords or private details inside. Encrypted tokens, called JWE, have five parts instead of three."],
      ["Is it OK to paste a live token here?", "The token stays in the page. It's still better to use an expired or test token when you can, because a live one works like a password until it expires. Take care with screen shares and screenshots too."],
      ["What do exp, iat and nbf mean?", "They're dates. \"exp\" is when the token stops working, \"iat\" is when it was issued, and \"nbf\" is the earliest time it can be used. They're stored as seconds since 1 January 1970 (UTC)."],
      ["I found a JWT in my code or logs. What should I do?", "Treat it as leaked. End the session or revoke the token, and change the signing key if that was exposed too. The secret checker can look for other tokens and keys in the same text."],
      ["Does the token leave my browser?", "No. It's split and decoded by the page itself. You can check in your browser's developer tools: open the Network tab, paste a test token and watch for requests."],
    ],
  },
```

### [CHECK] list
| Tool | Check |
|---|---|
| password-generator | Length, character type and word count options and labels; full 7,776-word list; tested browsers |
| encrypt-file | **Largest size per browser (add as the first limit)**; button labels; file ending; stop button; one file at a time; phones tested |
| protect-id-photo | File types (JPG, PNG, WebP, HEIC, PDF) and PDF page limit; what it suggests; labels; save formats, including PDF; phones tested |
| scam-link-checker | Which tricks are detected; brand list; QR picture input; the three result labels |
| file-hash-checker | Algorithms; largest size tested (add as first limit); whether capitals and spaces are ignored |
| 2fa-code-generator | Inputs; SHA-256 and SHA-512; periods; HOTP refused; key hidden by default; account name shown |
| jwt-decoder | Claims with plain dates; "Bearer " prefix; message for cut or encrypted tokens |
| Guide | Five tool steps; that it saves a PDF; add one screenshot of a made-up specimen |

## 3. Wording changes in shared files

### Now untrue or too narrow
These describe Veilmend as only cleaning files before sharing. Change each one when the first new tool goes live. Name only tools that are live in that release.

**`src/tools.js`, privacy category**
- `tagline`: "Clean it before you share it." becomes **"Keep private things private."**
- `description`: becomes **"Veilmend: free privacy tools in your browser. Make strong passwords, protect a copy of your ID, clean photos and hide details before you share. No upload."** (release 1)
- `intro`: becomes **"Veilmend helps you keep private things private. Protect a copy of your ID, make a strong password, strip the location from a photo, and hide names and numbers before you paste into an AI chatbot. Everything runs in your browser and nothing is uploaded."** (release 1). Add "check a link before you tap it" at release 2 and "lock a file with a password" at release 3.
- FAQ "Are my files or text uploaded?": "reads and cleans your photos, PDFs, text and code" becomes **"No. Veilmend works on your files and text in your browser. Nothing you open, type or paste is sent to a server, and nothing is kept after you close the page."**
- FAQ "Does it catch everything?": last sentence becomes **"The tools that look for personal details show you what they found, so you can check before you share."**
- FAQ "Is it free?": becomes **"Yes. No sign up and no limit on how often you use it."** ("no watermark" is confusing next to the ID tool)

**`src/components/VeilmendHub.astro`**
- Review box, first sentence: "Every tool shows you what it found before anything is removed" becomes **"Tools that look for personal details show you what they found before anything is removed, so read the result before you share it."**
- "How Veilmend stays private", first sentence: becomes **"Everything you open, type or paste is handled on your own phone or computer."** Add at the end of that paragraph: **"The tool pages load no analytics, and a security policy stops them contacting other sites."**
- Same section, second paragraph, first sentences: becomes **"That's also why it's honest to say what Veilmend can't do. It can't change a file you've already sent, get back a lost password, or tell you that a link is safe."** Match to what is live.
- "Covering is not removing": "Veilmend's tools cover text with solid boxes by default" stays true. No change.
- "Veilmend vs online redaction services": rename to **"Veilmend vs tools that upload"**. The text still works.
- Extras: under "Before you send your ID", nothing to add. The guide is listed by itself under "Veilmend guides".
- Group titles are fine. Optional: "When you need a login code" to **"When you test a login code"**, because the page advises against everyday use.

**`src/veilmend.js`**
- `tagline`: "Private privacy tools in your browser" becomes **"Free privacy tools in your browser"**. (It isn't shown anywhere at the moment.)

**`src/pages/tools/[category].astro`**
- `imageAlt`: "that remove personal details from photos, PDFs and text in your browser" becomes **"that protect your files, photos, passwords and text in your browser"**.

**`src/pages/og/[slug].png.js`**, `tools-privacy`
- Title "Hide personal details before you share" becomes **"Keep private things private"**. Kicker "Strip hidden photo data and hide personal details before you share." becomes **"Protect your ID, make passwords and hide personal details."** The count is already automatic.

### Homepage, `src/components/Home.astro`, Veilmend band
- `title`: **"Keep private things private."**
- `text`: **"Stamp a copy of your ID before you send it, make a strong password, and hide names and card numbers before you paste text into AI. It all happens on your device."** (release 1)
- `flagship`: `"protect-id-photo"`, `cta`: **"Protect a copy of your ID"**.
- `BAND_TOOLS` is 8. With 12 tools, 3 of the other 11 won't show. The "All 12 privacy tools" button covers them. No fixed counts were found elsewhere: `{TOOLS.length}` is used on the homepage and About.
- `ToolAbout.astro`: see point 3 in section 0.

### Header, `src/components/Nav.astro`
- The hub header shows the first 4 privacy tools in registry order, so no new tool appears. Suggest showing `protect-id-photo`, `password-generator`, `scam-link-checker`, `text-scrubber`, with `VM_LABELS`: **"Protect ID"**, **"Passwords"**, **"Check a link"**.

### Related tools in `src/tools.js`
- `watermark-image`: add `"protect-id-photo"` to `related`, and add the FAQ **["Can I use this to watermark my ID?", "You can, but Veilmend's ID photo protector is made for that. It stamps who the copy is for and helps you cover your details."]**
- `protect-pdf`: add `"encrypt-file"` last in `related` (release 3).
- `remove-photo-metadata`, `screenshot-scrubber`: add `"protect-id-photo"` to `related`.

### Links from existing articles
Set `updated: <release date>` on each one that changes.

| Article | Change | Release |
|---|---|---|
| how-to-password-protect-a-pdf | After the tip "Use at least 12 characters, or three or four random words." add **"The [password generator](/tools/privacy/password-generator) makes both kinds."** | 1 |
| how-to-password-protect-a-pdf | At the end of "Tips": **"- Not a PDF? [Encrypt a file](/tools/privacy/encrypt-file) locks any type of file with a password."** | 3 |
| redact-screenshot-before-sharing | Related guides: **"- [How to send a copy of your ID more safely](/articles/send-copy-of-id-safely)"** | 1 |
| remove-location-from-photos | Common problems, "I need to hide something in the picture itself": add **"For a passport or driving licence, use the [ID photo protector](/tools/privacy/protect-id-photo)."** | 1 |
| how-to-redact-a-pdf-properly | Related guides: same guide link as above | 1 |
| uk-passport-photo-size | Related guides: **"- From Veilmend: [how to send a copy of your ID more safely](/articles/send-copy-of-id-safely)"** | 1 |
| check-code-for-leaked-api-keys | Common problems: new entry titled "It found a JWT. What's in it?": **Read it with the [JWT decoder](/tools/privacy/jwt-decoder). It shows the claims and expiry date, but doesn't prove the token is genuine.** | 4 |

## 4. Guide: facts to know when reviewing
- Employers can't rely on a scan or a video link alone and must hold the original. Landlords in England may check by video call, but also need the original. Both must keep a clear copy that can't be manually altered, including the signature.
- **Neither guide mentions watermarks.** The article says so and tells people to ask. It doesn't claim a stamped copy is accepted or refused.
- HM Passport Office has staff guidance on copyright and photocopying. It has no advice on sending copies that I could find.
- The statement that the UK driver number is built partly from surname and date of birth is general knowledge. I didn't find a GOV.UK page to cite for it.
- ICO pages used are marked "under review" because of the Data (Use and Access) Act. Re-check them before release.

## 5. Sources
Right to work: https://www.gov.uk/check-job-applicant-right-to-work, https://www.gov.uk/prove-right-to-work, employer's guide dated 1 October 2026.
Right to rent: https://www.gov.uk/prove-right-to-rent, https://www.gov.uk/check-tenant-right-to-rent-documents/copy-documents, landlord's guide dated 1 October 2026.
ICO: data minimisation, redaction, right to erasure, identity theft, complaints.
Fraud: https://stopthinkfraud.campaign.gov.uk, GOV.UK news on Report Fraud (4 December 2025), https://www.cifas.org.uk/pr (£30 for two years), https://www.gov.uk/report-suspicious-emails-websites-phishing (7726 and report@phishing.gov.uk).
Passport: HM Passport Office copyright guidance, https://www.gov.uk/report-a-lost-or-stolen-passport, https://www.gov.uk/passport-advice-line. Passwords: NCSC "Three random words".
**Could not open (blocked with 403):** reportfraud.police.uk and getsafeonline.org. The Report Fraud details come from GOV.UK. Get Safe Online's checker was seen only in search results, so open it once before release because a scam-link-checker FAQ names it.

## 6. Checks
- `npm run lint`: exit 0, existing warnings only. `npm run typecheck`: 0 errors, 0 warnings.
- `npx vitest run`: 646 passed, 1 failed. The failure is the expected `tool-icons.test.js` (7 icons not merged yet).
- `npm run build`: OK, 135 pages. Also built with this registry block pasted in and `encrypt-file` set to `coming-soon` (release 1): OK, and the guide has no link to it.
- Uniqueness script: 103 tool, preset, hub and article pages, plus all 135 built pages. No duplicate titles or descriptions. New full titles are 50 to 55 characters, descriptions 152 to 159. No new FAQ question or answer repeats across tool pages, apart from the site's generic ones.
- URLs: the only source change is one new article, so no existing URL changes. `compress-image-to-100kb` is used by both a tool and an article, as before.
- Guide viewed at 390 px and 1440 px, light and dark: no sideways scroll, no page errors. Its links to `protect-id-photo` and `encrypt-file` return 404 on this branch until those pages are merged. All other internal links work.
