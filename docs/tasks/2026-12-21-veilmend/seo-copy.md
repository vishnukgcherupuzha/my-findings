# Veilmend SEO copy deck (package J)

Paste-ready `ToolDef` fields for `src/tools.js` (lead owns it). Base.astro appends " · Veilmend" / " · Linemend", so titles are the phrase only (all 26-46 chars). Descriptions are 150-160 chars (checked with a script). `// VERIFY:` lines are details from the spec that need checking against the finished tool. Remove the comments once checked.

Rules followed: search phrase first, UK English, no statistics, no reviews, no "100% safe", every tool says detection is not perfect and asks the user to check.

## 1. Photo metadata remover (existing, `/tools/privacy/remove-photo-metadata`)

```js
  {
    slug: "remove-photo-metadata", category: "privacy", status: "live",
    icon: "map-pin-off",
    name: "Photo metadata remover",
    productName: "Veilmend Photo Metadata Remover",
    guide: "/articles/remove-location-from-photos",
    related: ["screenshot-scrubber", "text-scrubber", "image-editor", "convert-image"],
    title: "Remove Photo Metadata Free: Strip GPS and EXIF",
    h1: "Remove photo metadata and location",
    description: "Remove photo metadata free: strip GPS location, camera, date and XMP data from JPEG, PNG and WebP photos. No re-compression, no upload, runs in your browser.",
    blurb: "See and strip the hidden location, camera and date data in your photos before you post or share them. No quality loss.",
    promise: "See what your photos give away, then strip the location, camera and date data without touching the picture.",
    tag: "New",
    keywords: ["remove photo metadata", "remove exif", "remove gps from photo", "strip exif data", "exif remover"],
    features: ["Shows GPS location, camera and date before removing", "JPEG, PNG and WebP", "No re-compression, so no quality loss", "Keeps photos the right way up", "Batch with ZIP download"],
    steps: ["Drop one or more photos on the page.", "Check what each photo was giving away.", "Download the clean copies, one by one or as a ZIP."],
    faq: [
      ["What does it remove?", "EXIF (GPS, camera, date, software), XMP, IPTC and comments. It keeps the colour profile so colours look the same."],
      ["Does it lower the quality?", "No. The picture data is copied byte for byte. Only the hidden metadata is cut out."],
      ["Will my portrait photo turn sideways?", "No. Phones store rotation in the metadata, so we keep that one tag and remove everything else."],
      ["What about HEIC photos from iPhone?", "HEIC isn't supported yet. Share the photo as JPEG (most apps do this automatically) and drop that in."],
      ["Are my photos uploaded?", "No. Everything runs in your browser, so your photos never leave your device."],
      ["What is Veilmend?", "Veilmend is the name of the free privacy tools on vshnoooooo.uk, the sister of Linemend (PDF) and Picmend (image). Every tool runs in your browser."],
    ],
  },
```
OG alt: "Veilmend photo metadata remover showing a photo's GPS location, camera and date before they are removed"

## 2. Text scrubber for AI (existing, `/tools/privacy/text-scrubber`)

```js
  {
    slug: "text-scrubber", category: "privacy", status: "live",
    icon: "eye-off",
    name: "Text scrubber for AI",
    productName: "Veilmend Text Scrubber",
    guide: "/articles/remove-personal-info-from-pdf-before-ai",
    related: ["pdf-scrubber", "secret-checker", "screenshot-scrubber"],
    title: "Hide Personal Info Before Using ChatGPT",
    h1: "Hide personal info before you paste into AI",
    description: "Hide emails, phone numbers, card numbers, names and API keys before pasting into ChatGPT, Claude or Gemini, then restore them in the reply. Runs in your browser.",
    blurb: "Hide emails, phone numbers, card numbers, names and keys before pasting into an AI chatbot, then put them back in its reply.",
    promise: "Swap personal details for placeholders before you paste into ChatGPT, Claude or Gemini, then swap them back in the answer.",
    tag: "New",
    keywords: ["redact text for chatgpt", "anonymise text", "remove personal data from text", "pii scrubber", "ai privacy"],
    features: ["Emails, phones, cards, IBANs, NI numbers, postcodes and more", "API keys and secret tokens", "Your own custom words", "Restore originals in the AI's reply", "Nothing stored, ever"],
    steps: ["Paste your text and add any names to hide.", "Tap anything that isn't private to keep it, then copy the safe text into the AI.", "Paste the AI's reply into step 2 to put your details back."],
    faq: [
      ["Is my text saved anywhere?", "No. The text and the list of swaps only live in this page's memory. Close or refresh the page and they're gone."],
      ["Does it catch everything?", "It catches common patterns, but it can't know every name. Add names and company names in the custom words box, and always read the result before sharing."],
      ["Why numbered placeholders?", "So the AI can still tell people and details apart, and so the tool can put the right value back in its reply."],
      ["Which AI chatbots does it work with?", "Any of them. It gives you plain text to copy, so it works the same with ChatGPT, Claude, Gemini, Copilot or anything else you paste into."],
      ["Can I scrub a PDF instead of text?", "Yes. The PDF scrubber finds the same details in a PDF, lets you review each one, and gives you clean text or a clean PDF."],
    ],
  },
```
OG alt: "Veilmend text scrubber replacing an email and phone number with numbered placeholders before pasting into AI"

## 3. PDF scrubber for AI (new, `/tools/privacy/pdf-scrubber`)

```js
  {
    slug: "pdf-scrubber", category: "privacy", status: "live",
    icon: "file-lock",
    name: "PDF scrubber for AI",
    productName: "Veilmend PDF Scrubber",
    guide: "/articles/remove-personal-info-from-pdf-before-ai",
    related: ["text-scrubber", "redact-pdf", "secret-checker", "screenshot-scrubber"],
    title: "Remove Personal Info From PDF Before AI",
    h1: "Remove personal info from a PDF before AI",
    description: "Find names, emails, phone numbers, card numbers and more in a PDF, review each match, then export clean text for AI or a clean PDF. Free, runs in your browser.",
    blurb: "Find personal details in a PDF, review each match, then export clean text for an AI chatbot or a clean PDF.",
    promise: "Open a PDF, check every personal detail it finds, then take away clean text or a clean PDF. Nothing is uploaded.",
    tag: "New",
    keywords: ["remove personal information from pdf", "anonymise pdf", "redact pdf for chatgpt", "remove names from pdf", "pdf pii remover"],
    features: [
      "Finds emails, phone numbers, names, addresses, postcodes, card numbers, IBANs and NI numbers",
      "Spots API keys and tokens too",
      "Review every match, keep or hide each one, and add your own words",
      "Clean text with numbered placeholders, ready to paste into AI",
      "Clean PDF: pages with hidden details are rebuilt as images, so the text is removed",
    ],
    steps: [
      "Drop a PDF on the page. It opens in your browser; nothing is uploaded.",
      "Go through the matches. Keep anything that isn't private and add anything it missed.",
      "Copy or download the clean text, or download a clean PDF. Check it before you share it.",
    ],
    limits: [
      "Detection looks for patterns, so it can miss things, especially unusual names. Always read the result.",
      "Scanned PDFs have no text layer, so details in them are not found.", // VERIFY: no OCR in the PDF scrubber
      "In the clean PDF, pages with hidden details become images. Their text can't be selected or searched.",
      "Files up to 50 MB.", // VERIFY: size limit
    ],
    faq: [
      ["Is my PDF uploaded?", "No. The PDF is opened and checked by code running in your browser. Nothing in it is sent anywhere."],
      ["What does it look for?", "Emails, phone numbers, names, addresses, UK postcodes, card numbers, IBANs, sort codes, National Insurance numbers, IP addresses, and API keys or tokens. You can add your own words, such as a company name."],
      ["Does it catch everything?", "No tool can promise that. It finds common patterns, but names and addresses are hard to spot reliably. Review every match, add anything it missed, and read the result before you share it."],
      ["What is the difference between clean text and a clean PDF?", "Clean text swaps each detail for a placeholder like [EMAIL_1], which is handy for pasting into ChatGPT, Claude or Gemini. A clean PDF keeps the look of the document: each page with hidden details is rebuilt as an image with the details blacked out, so the original text on that page is not in the file."],
      ["Does it work with scanned PDFs?", "Not yet. A scan is a picture of a page with no text to search, so nothing is found. Use Redact PDF to draw boxes over the details by hand."], // VERIFY: no OCR
      ["Can it open password-protected PDFs?", "Yes. You'll be asked for the password, and it's only used in your browser."], // VERIFY: password prompt in UI
    ],
  },
```
OG alt: "Veilmend PDF scrubber listing emails and phone numbers found in a PDF, each with a keep or hide choice"

## 4. Screenshot scrubber (new, `/tools/privacy/screenshot-scrubber`)

```js
  {
    slug: "screenshot-scrubber", category: "privacy", status: "live",
    icon: "scan-eye",
    name: "Screenshot scrubber",
    productName: "Veilmend Screenshot Scrubber",
    guide: "/articles/redact-screenshot-before-sharing",
    related: ["remove-photo-metadata", "text-scrubber", "secret-checker", "image-editor"],
    title: "Redact Screenshot Online Free, No Upload",
    h1: "Redact a screenshot before you share it",
    description: "Hide names, emails, numbers and faces in a screenshot before you share it. On-device text and face detection suggests boxes for you to check. Free, no upload.",
    blurb: "On-device text and face detection suggests what to hide. Check the boxes, add your own, then save a clean copy.",
    promise: "Drop a screenshot, review the suggested boxes, and save a clean copy without metadata. It never leaves your device.",
    tag: "New",
    keywords: ["redact screenshot", "blur screenshot online", "hide personal info in screenshot", "censor screenshot", "black out text in image"],
    features: [
      "Reads the text in your screenshot on your device and flags personal details",
      "Finds faces and suggests a blur",
      "Solid boxes for text by default, because blurred text can sometimes be read back",
      "Draw, move and remove boxes yourself",
      "Saves a new image with metadata stripped",
    ],
    steps: [
      "Drop, paste or choose a screenshot. Nothing is uploaded.",
      "Check each suggested box. Remove the ones you don't need and draw any that are missing.",
      "Save the clean copy and look over it before you share it.",
    ],
    limits: [
      "Text recognition can misread small, stylised or low-contrast text, so check every line yourself.",
      "Face detection can miss faces that are small, turned away or partly hidden.",
      "The first scan downloads the text and face models once, then they run on your device.", // VERIFY: model names and sizes, shown before download?
      "PNG, JPEG and WebP.", // VERIFY: accepted formats and paste support
    ],
    faq: [
      ["Is my screenshot uploaded?", "No. The text and face detection run on your device. Only the detection models are downloaded, once, the first time you scan."],
      ["Why solid boxes instead of blur for text?", "Blurred or pixelated text can sometimes be partly read back, especially short words and numbers. A solid box leaves nothing to recover. Faces get a blur by default, and you can switch any box."],
      ["Does it find everything?", "No. It suggests boxes for the text and faces it recognises, and it can miss some. Check the whole image and draw boxes over anything it missed before you save."],
      ["Does the saved image keep metadata?", "No. The clean copy is a new image, so location, device and date data from the original are not carried across."],
      ["Which languages does it read?", "It is tuned for English text."], // VERIFY: OCR language pack(s) shipped
      ["Does it work on my phone?", "Yes. It works in modern mobile browsers. Scanning a large screenshot can take a few seconds on older phones."], // VERIFY: mobile performance
    ],
  },
```
OG alt: "Veilmend screenshot scrubber with solid boxes over an email and phone number and a blurred face"

## 5. Secret checker (new, `/tools/privacy/secret-checker`)

```js
  {
    slug: "secret-checker", category: "privacy", status: "live",
    icon: "key-round",
    name: "Secret checker",
    productName: "Veilmend Secret Checker",
    guide: "/articles/check-code-for-leaked-api-keys",
    related: ["text-scrubber", "pdf-scrubber", "screenshot-scrubber"],
    title: "Check Code for Leaked API Keys, Free",
    h1: "Check code and logs for leaked secrets",
    description: "Paste code or logs, or drop a file, to find API keys, tokens and private keys before you share them. See type, line and severity, then copy a redacted version.",
    blurb: "Find API keys, tokens and private keys in code or logs. See where they are, then copy a redacted version.",
    promise: "Paste code or logs and see which keys and tokens are in there, line by line, without ever showing the full secret.",
    tag: "New",
    keywords: ["check code for api keys", "secret scanner online", "find leaked api keys", "detect secrets in code", "redact api key from logs"],
    features: [
      "Flags API keys, access tokens, secrets in URLs and private keys",
      "Shows the type, line number and severity of each one",
      "Never shows a full secret, only a masked preview",
      "Copy a redacted version in one click",
      "Paste text or drop a file. Nothing is uploaded",
    ],
    steps: [
      "Paste code, a config file or logs, or drop a file.",
      "Read the findings: type, line, severity and a masked preview.",
      "Copy the redacted version, and rotate any real key that was exposed.",
    ],
    limits: [
      "Pattern matching can't see every secret. Custom formats may be missed, and some harmless strings may be flagged.",
      "Finding a key doesn't tell you whether it still works. Treat any real key you have shared as exposed and rotate it.",
      "Text files only.", // VERIFY: accepted file types and size limit
    ],
    faq: [
      ["Is my code uploaded?", "No. The check runs in your browser. Your code, logs and any keys in them are never sent anywhere."],
      ["What does it find?", "Common key and token formats, such as cloud provider keys, Git hosting tokens, payment keys, chat app tokens, AI provider keys, JSON Web Tokens and private key blocks, plus secrets in URL parameters."], // VERIFY: final rule list in detectSecrets
      ["Why doesn't it show the full key?", "So the results are safe to look at on a shared screen or in a screenshot. You see the type, the line and a masked preview such as the first and last few characters."],
      ["What does severity mean?", "High is for things that give direct access, such as private keys and live provider keys. Medium and low are for tokens that are often short-lived or test keys. Treat every real finding seriously."], // VERIFY: severity mapping
      ["It found a real key. What now?", "Revoke or rotate it with the provider straight away, then check the provider's logs for use you don't recognise. Deleting it from a file or chat doesn't help once it has been shared."],
      ["Does a clean result mean there are no secrets?", "No. It means none of the known patterns matched. Read the text yourself before you share it."],
    ],
  },
```
OG alt: "Veilmend secret checker listing an API key and a private key by line number and severity, with masked previews"

## 6. Redact PDF (new, Linemend, `/tools/pdf/redact-pdf`, cross-listed on Veilmend)

```js
  {
    slug: "redact-pdf", category: "pdf", status: "live",
    icon: "square-dashed",
    name: "Redact PDF",
    productName: "Linemend Redact PDF",
    guide: "/articles/how-to-redact-a-pdf-properly",
    related: ["pdf-scrubber", "whiteout-pdf", "pdf-editor", "compress-pdf"],
    title: "Redact PDF Online Free, No Upload",
    h1: "Redact a PDF properly",
    description: "Redact a PDF free: mark text or areas and remove them for real, not just cover them. Metadata, attachments and hidden layers go too. Runs in your browser.",
    blurb: "Mark what to hide and remove it from the file, not just cover it. Cleans metadata, attachments and hidden layers too.",
    promise: "Black out text and areas so they're gone from the file, not hidden under a box. Your PDF never leaves your device.",
    tag: "New",
    keywords: ["redact pdf", "redact pdf free", "black out text in pdf", "remove text from pdf permanently", "pdf redaction tool"],
    features: [
      "Select text or draw boxes over anything you need to hide", // VERIFY: text selection and search in RedactPdf UI
      "Pages with redactions are rebuilt as images, so the content underneath is removed",
      "Strips metadata, attachments, JavaScript and hidden layers from the whole file",
      "Removes form fields and comments on redacted pages",
      "Tells you which pages were turned into images",
    ],
    steps: [
      "Drop a PDF on the page. It opens in your browser; nothing is uploaded.",
      "Mark everything you need to hide, page by page.",
      "Download the redacted PDF, then open it and check that what you hid is gone.",
    ],
    limits: [
      "Pages with redactions become images. Their text can no longer be selected, searched or read aloud by screen readers, and the file may get bigger.",
      "Redaction is permanent in the new file. Keep your original somewhere safe.",
      "You choose what to redact. Check every page, including headers, footers and small print.",
      "Digital signatures in the original are not kept.", // VERIFY
      "Files up to 50 MB.", // VERIFY
    ],
    faq: [
      ["What is the difference between redacting and covering?", "Covering puts a black or white box on top, and the text underneath is often still in the file, where it can be copied or searched. Redacting removes it. Redact PDF rebuilds each redacted page as an image with the boxes burned in."],
      ["Is the hidden text really gone?", "From redacted pages, yes: the original text and images on those pages are not in the new file. To check, open the result and try to select, copy or search for a redacted word."],
      ["Why are some pages turned into images?", "It is the dependable way to make sure nothing is left under a box. Pages without redactions keep their text. The tool lists which pages were rebuilt."],
      ["What else does it remove?", "Document metadata (title, author, software and dates), attachments, JavaScript, hidden layers, and form fields and comments on redacted pages."],
      ["Is my PDF uploaded?", "No. It is opened and redacted by code running in your browser and never sent to a server."],
      ["Can I redact a password-protected PDF?", "Yes. You'll be asked for the password, and the redacted copy is saved without it."], // VERIFY: password support and whether output keeps encryption
    ],
  },
```
OG alt: "Linemend Redact PDF with black redaction boxes over names on a page and a note that the page was rebuilt as an image"

Also tighten the existing `whiteout-pdf` FAQ (lead edits): end the "Is whiting out the same as redacting?" answer with "For sensitive information use [Redact PDF](/tools/pdf/redact-pdf), which removes it." (plain text in tools.js: "...use Redact PDF, which removes the content instead of covering it."). Same for the `pdf-editor` limit "Eraser patches cover content visually...": add "Use Redact PDF to remove it."

## Internal links (who should link to which new page)

| From | To | Done by |
|---|---|---|
| `/articles/remove-location-from-photos` | screenshot-scrubber, redact-screenshot guide (both 404 until live) | J (done) |
| `/articles/blur-faces-in-photo` | Veilmend name on the metadata remover (done by J); add a screenshot-scrubber link in "Common problems" after `topic/image-editor-ai` merges (that branch edits nearby lines) | J / Lead |
| `/articles/private-photo-editor-alternative` | Veilmend name on the metadata remover | J (done) |
| `/articles/how-to-edit-a-pdf` (whiteout mention) | `/tools/pdf/redact-pdf`, `/articles/how-to-redact-a-pdf-properly` | Lead or Linemend owner |
| `/articles/free-adobe-acrobat-alternative` line 38 "redaction" | `/tools/pdf/redact-pdf` | Lead |
| `/articles/free-pdf-tools-guide` | `/tools/pdf/redact-pdf`, `/tools/privacy/pdf-scrubber` | Lead |
| `whiteout-pdf`, `pdf-editor` tool FAQ/limits | `/tools/pdf/redact-pdf` | Lead (tools.js) |
| `text-scrubber` related + guide | pdf-scrubber, secret-checker, guide article | Lead (tools.js, above) |
| `image-editor` related | screenshot-scrubber | Lead (tools.js) |
| New guides cross-link each other and the hub `/tools/privacy` | | J (done) |
| `/tools/image/ai-privacy` | note that Veilmend's screenshot scrubber models run on-device too | Lead/D, once G names the models |
