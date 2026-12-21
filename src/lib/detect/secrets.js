// Secret rules: private keys, provider tokens, passwords in URLs and generic `password=` style assignments.
// Order is priority: when two matches overlap, the earlier rule wins. Specific formats come before generic ones.
// A rule with a named group `v` (and the `d` flag) reports only that group, e.g. the value after `password=`.
import { looksSecret } from "./validators.js";

const B = "(?<![\\w-])"; // token start: not inside a longer word
const E = "(?![\\w-])";  // token end
const tok = (src) => new RegExp(`${B}(?:${src})${E}`, "g");

/** PEM / OpenSSH / PGP private key blocks. Found with indexOf so a missing END line can't cause quadratic scans. */
function* privateKeys(text) {
  const begin = /-----BEGIN ((?:[A-Z0-9]+ ){0,4}PRIVATE KEY(?: BLOCK)?)-----/g;
  // Body of an unterminated (truncated) key: following base64 lines, PEM headers and blank lines only.
  const tail = /(?:(?:\r?\n|\\n)(?:[A-Za-z0-9+/]{20,128}={0,2}|=[A-Za-z0-9+/]{4}|[A-Za-z-]{1,40}: [^\r\n]{0,200}|[ \t]*)){0,4000}/y;
  const noEnd = new Set();
  for (let m; (m = begin.exec(text));) {
    const endMark = `-----END ${m[1]}-----`;
    const from = begin.lastIndex;
    let end = -1;
    if (!noEnd.has(endMark)) {
      const at = text.indexOf(endMark, from);
      if (at === -1) noEnd.add(endMark);
      else if (at - from <= 65536) end = at + endMark.length;
    }
    if (end === -1) { tail.lastIndex = from; tail.exec(text); end = tail.lastIndex; while (end > from && /\s/.test(text[end - 1])) end--; }
    yield { start: m.index, end };
    begin.lastIndex = end;
  }
}

const DB_SCHEMES = "postgres(?:ql)?|mysql|mariadb|mongodb(?:\\+srv)?|redis|rediss|amqps?|mssql|sqlserver|cockroachdb|clickhouse|couchdb|neo4j(?:\\+s)?|jdbc:[a-z]+";
const URL_PASSWORD_PLACEHOLDER = /^(?:\*+|x+|\$\{.*\}|<.*>|\{.*\}|\[.*\]|:?password|pass|pwd|secret|changeme)$/i;
const SECRET_QUERY = /[?&#](?:[\w.-]*(?:token|secret|key|sig|signature|password|passwd|pwd|auth|session|credential)[\w.-]*|code|apikey|X-Amz-[\w-]+)=[^&#\s]+/i;

/** Secret rules in priority order. `severity` here overrides the type default. */
export const SECRET_RULES = [
  { id: "private-key", type: "PRIVATE_KEY", label: "Private key", severity: "high", scan: privateKeys },
  { id: "anthropic", type: "SECRET", label: "Anthropic API key", severity: "high", re: tok("sk-ant-[A-Za-z0-9_-]{20,}") },
  { id: "openai", type: "SECRET", label: "OpenAI API key", severity: "high", re: tok("sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}") },
  { id: "github", type: "SECRET", label: "GitHub token", severity: "high", re: tok("(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,}") },
  { id: "gitlab", type: "SECRET", label: "GitLab token", severity: "high", re: tok("(?:glpat|glptt|gldt|glrt|glcbt|gloas)-[A-Za-z0-9_-]{20,}") },
  { id: "aws-access-key-id", type: "SECRET", label: "AWS access key ID", severity: "medium", re: tok("(?:AKIA|ASIA|ABIA|ACCA)[0-9A-Z]{16}") },
  {
    id: "aws-secret-access-key", type: "SECRET", label: "AWS secret access key", severity: "high",
    re: /(?:aws[_-]?secret[_-]?(?:access[_-]?)?key|secret[_-]?access[_-]?key)["']?[ \t]*(?:=|:|=>)[ \t]*["']?(?<v>[A-Za-z0-9/+]{40})(?![A-Za-z0-9/+=])/dgi,
  },
  { id: "google-api-key", type: "SECRET", label: "Google API key", severity: "high", re: tok("AIza[0-9A-Za-z_-]{35}") },
  { id: "google-oauth-secret", type: "SECRET", label: "Google OAuth client secret", severity: "high", re: tok("GOCSPX-[A-Za-z0-9_-]{28}") },
  { id: "google-oauth-token", type: "SECRET", label: "Google OAuth access token", severity: "high", re: tok("ya29\\.[0-9A-Za-z_-]{20,}") },
  { id: "slack-webhook", type: "SECRET", label: "Slack webhook URL", severity: "high", re: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]{6,}\/B[A-Z0-9]{6,}\/[A-Za-z0-9]{20,}/g },
  { id: "slack", type: "SECRET", label: "Slack token", severity: "high", re: tok("xox[abposre]-[A-Za-z0-9-]{10,}|xapp-\\d-[A-Z0-9]+-\\d+-[a-z0-9]+") },
  { id: "stripe-secret", type: "SECRET", label: "Stripe secret key", severity: "high", re: tok("(?:sk|rk)_(?:live|test)_[0-9A-Za-z]{16,}") },
  { id: "stripe-webhook", type: "SECRET", label: "Stripe webhook secret", severity: "high", re: tok("whsec_[A-Za-z0-9]{24,}") },
  { id: "stripe-publishable", type: "SECRET", label: "Stripe publishable key", severity: "low", re: tok("pk_(?:live|test)_[0-9A-Za-z]{16,}") },
  { id: "twilio-api-key", type: "SECRET", label: "Twilio API key SID", severity: "medium", re: tok("SK[0-9a-fA-F]{32}") },
  {
    id: "twilio-auth-token", type: "SECRET", label: "Twilio auth token", severity: "high",
    re: /twilio[\w-]{0,20}?(?:auth)?[_-]?token["']?[ \t]*(?:=|:|=>)[ \t]*["']?(?<v>[0-9a-f]{32})(?![\w-])/dgi,
  },
  { id: "sendgrid", type: "SECRET", label: "SendGrid API key", severity: "high", re: tok("SG\\.[A-Za-z0-9_-]{22}\\.[A-Za-z0-9_-]{43}") },
  { id: "npm", type: "SECRET", label: "npm token", severity: "high", re: tok("npm_[A-Za-z0-9]{36}") },
  { id: "pypi", type: "SECRET", label: "PyPI token", severity: "high", re: tok("pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}") },
  { id: "huggingface", type: "SECRET", label: "Hugging Face token", severity: "high", re: tok("hf_[A-Za-z0-9]{34,}") },
  { id: "discord-webhook", type: "SECRET", label: "Discord webhook URL", severity: "high", re: /https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d{5,}\/[A-Za-z0-9_-]{20,}/g },
  { id: "discord-bot", type: "SECRET", label: "Discord bot token", severity: "high", re: tok("[MNO][A-Za-z0-9_-]{23,27}\\.[A-Za-z0-9_-]{6}\\.[A-Za-z0-9_-]{27,38}") },
  { id: "telegram-bot", type: "SECRET", label: "Telegram bot token", severity: "high", re: tok("\\d{8,10}:[A-Za-z0-9_-]{35}") },
  { id: "azure-storage-key", type: "SECRET", label: "Azure storage account key", severity: "high", re: /AccountKey=(?<v>[A-Za-z0-9+/]{86}==)/dg },
  { id: "jwt", type: "SECRET", label: "JSON Web Token", severity: "medium", re: tok("eyJ[A-Za-z0-9_-]{10,}\\.eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}") },
  {
    id: "db-connection-string", type: "SECRET", label: "Database connection string with password", severity: "high",
    re: new RegExp(`\\b(?:${DB_SCHEMES}):\\/\\/[^\\s:@\\/?#"'<>]{0,256}:(?<pw>[^\\s@\\/?#"'<>]{1,256})@[^\\s"'<>\`]+`, "gi"),
    test: (_v, _t, _i, m) => !URL_PASSWORD_PLACEHOLDER.test(m.groups.pw),
  },
  {
    id: "basic-auth-url", type: "SECRET", label: "Password in a link", severity: "high",
    re: /\b(?:https?|ftps?|sftp|ssh|smtps?|imaps?|ldaps?|git):\/\/[^\s:@/?#"'<>]{1,256}:(?<pw>[^\s@/?#"'<>]{1,256})@[^\s"'<>`)\]]+/gi,
    test: (_v, _t, _i, m) => !URL_PASSWORD_PLACEHOLDER.test(m.groups.pw),
  },
  {
    id: "url-secret-param", type: "URL", label: "Link with a key or token", severity: "high",
    re: /\bhttps?:\/\/[^\s<>"'`)\]]+/g,
    trim: /[.,;:!?]+$/, // trailing punctuation belongs to the sentence
    test: (v) => SECRET_QUERY.test(v),
  },
  {
    id: "generic-assignment", type: "SECRET", label: "Password or secret in an assignment", severity: "medium",
    re: /(?:passw(?:or)?d|pwd|passphrase|secret|api[_-]?key|access[_-]?key|auth[_-]?token|access[_-]?token|refresh[_-]?token|client[_-]?secret|private[_-]?key|token)[\w.-]{0,20}?["']?[ \t]*(?:=|:=|=>|:)[ \t]*(?:"(?<vq>(?:[^"\\\n]|\\.){8,256})"|'(?<vs>(?:[^'\\\n]|\\.){8,256})'|`(?<vb>(?:[^`\\\n]|\\.){8,256})`|(?<v>[^\s"'`&]{8,256}))/dgi,
    test: (v) => looksSecret(v),
  },
  {
    id: "bearer-token", type: "SECRET", label: "Bearer token", severity: "medium",
    re: /\b[Bb]earer[ \t]+(?<v>[A-Za-z0-9._~+/-]{16,}=*)/dg,
    test: (v) => looksSecret(v),
  },
];

