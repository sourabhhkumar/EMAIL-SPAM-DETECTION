/**
 * Supplementary rule-based security indicator scanner.
 * Strictly separate from ML classification: never opens URLs or executes attachments.
 */

export interface SecurityIndicator {
  category: string;
  severity: 'Low' | 'Medium' | 'High';
  matchedPhrases: string[];
  guidance: string;
}

export interface SecurityScanResult {
  ruleRiskScore: number; // count of weighted rule hits (0+)
  indicatorCount: number;
  hasSuspiciousUrl: boolean;
  senderWarning: string | null;
  indicators: SecurityIndicator[];
  urlsDetected: string[];
}

interface RuleDef {
  category: string;
  severity: 'Low' | 'Medium' | 'High';
  patterns: RegExp[];
  guidance: string;
}

const RULES: RuleDef[] = [
  {
    category: 'Urgent Payment Requests',
    severity: 'High',
    patterns: [
      /\b(?:pay(?:ment)?\s+(?:immediately|now|urgently|overdue)|wire\s+transfer|gift\s+card|send\s+money|bitcoin|crypto\s+transfer|final\s+notice)\b/gi,
    ],
    guidance: 'Verify payment demands through an independent, known phone number or billing portal.',
  },
  {
    category: 'Prize & Lottery Scams',
    severity: 'High',
    patterns: [
      /\b(?:congratulations|you\s+(?:have\s+)?won|free\s+prize|claim\s+your\s+(?:prize|reward|bonus)|lottery|jackpot|cash\s+draw|guaranteed\s+winner)\b/gi,
    ],
    guidance: 'Unsolicited prize or cash-draw claims are a common lure for advance-fee fraud.',
  },
  {
    category: 'Password & Credential Requests',
    severity: 'High',
    patterns: [
      /\b(?:enter\s+your\s+password|confirm\s+your\s+password|reset\s+password\s+immediately|one[- ]time\s+(?:code|otp|passcode)|share\s+your\s+(?:pin|cvv|ssn))\b/gi,
    ],
    guidance: 'Legitimate organizations do not ask for passwords, OTPs, or PINs over email or SMS.',
  },
  {
    category: 'Account Verification Requests',
    severity: 'Medium',
    patterns: [
      /\b(?:verify\s+your\s+account|account\s+(?:suspended|locked|compromised|limited)|urgent\s+reply\s+required|keep\s+your\s+(?:account|service)\s+active|update\s+billing\s+details)\b/gi,
    ],
    guidance: 'Navigate directly to the service by typing its official address instead of following message links.',
  },
  {
    category: 'Financial Fraud Phrases',
    severity: 'High',
    patterns: [
      /\b(?:bank\s+account\s+details|tax\s+refund|inheritance|beneficiary|unclaimed\s+funds|double\s+your\s+money|risk[- ]free\s+investment|processing\s+fee)\b/gi,
    ],
    guidance: 'Never disclose bank details or pay upfront fees to unlock promised funds.',
  },
];

const URL_REGEX = /(?:https?:\/\/|www\.)[^\s<>"')]+/gi;
const SHORTENER_HOSTS = /\b(?:bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|rb\.gy|cutt\.ly|shorturl\.at)\b/i;
const IP_URL_REGEX = /^https?:\/\/\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:\/|$)/i;
const SUSPICIOUS_TLD = /\.(?:xyz|top|click|zip|mov|tk|ml|ga|cf|gq|work|rest)(?:\/|$|\?)/i;

export function analyzeSecurityIndicators(
  subject: string,
  body: string,
  sender = ''
): SecurityScanResult {
  const combined = `${subject}\n${body}`;
  const indicators: SecurityIndicator[] = [];
  let ruleRiskScore = 0;

  for (const rule of RULES) {
    const matched = new Set<string>();
    for (const pattern of rule.patterns) {
      pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = pattern.exec(combined)) !== null) {
        matched.add(m[0].trim().toLowerCase());
        if (matched.size >= 5) break;
      }
    }
    if (matched.size > 0) {
      indicators.push({
        category: rule.category,
        severity: rule.severity,
        matchedPhrases: Array.from(matched),
        guidance: rule.guidance,
      });
      ruleRiskScore += rule.severity === 'High' ? 3 : rule.severity === 'Medium' ? 2 : 1;
    }
  }

  // Passive URL pattern inspection (never resolves or opens URLs)
  const urlsDetected = Array.from(new Set((combined.match(URL_REGEX) ?? []).slice(0, 10)));
  const suspiciousUrlNotes: string[] = [];
  for (const rawUrl of urlsDetected) {
    if (IP_URL_REGEX.test(rawUrl)) suspiciousUrlNotes.push(`IP-based link (${rawUrl.slice(0, 48)})`);
    else if (SHORTENER_HOSTS.test(rawUrl)) suspiciousUrlNotes.push(`Shortened URL (${rawUrl.slice(0, 48)})`);
    else if (SUSPICIOUS_TLD.test(rawUrl)) suspiciousUrlNotes.push(`High-risk TLD (${rawUrl.slice(0, 48)})`);
    else if (/^http:\/\//i.test(rawUrl)) suspiciousUrlNotes.push(`Unencrypted HTTP (${rawUrl.slice(0, 48)})`);
  }

  if (suspiciousUrlNotes.length > 0) {
    indicators.push({
      category: 'Suspicious URL Patterns',
      severity: 'High',
      matchedPhrases: suspiciousUrlNotes.slice(0, 4),
      guidance: 'Do not click shortened, unencrypted, IP-hosted, or unexpected links.',
    });
    ruleRiskScore += 3;
  }

  // Sender address sanity check (passive format inspection only)
  let senderWarning: string | null = null;
  const trimmedSender = sender.trim();
  if (trimmedSender) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailPattern.test(trimmedSender)) {
      senderWarning = 'Sender address format appears invalid or malformed.';
      ruleRiskScore += 1;
    } else if (
      /(?:support|security|admin|verify|billing|paypal|amazon|bank)[^@]*@(?:gmail|yahoo|hotmail|outlook)\./i.test(
        trimmedSender
      )
    ) {
      senderWarning =
        'Sender claims an official-sounding name using a free webmail domain — verify authenticity carefully.';
      ruleRiskScore += 2;
    }
  }

  return {
    ruleRiskScore,
    indicatorCount: indicators.length,
    hasSuspiciousUrl: suspiciousUrlNotes.length > 0,
    senderWarning,
    indicators,
    urlsDetected,
  };
}
