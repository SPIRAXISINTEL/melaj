# @melaj/engines

Analysis engine layer of the Melaj platform. Every engine follows the same
rule: **works with zero external services**, upgrades itself automatically
when you point it at a real engine via env vars.

| Engine | Env | Fallback when unset |
|---|---|---|
| Reacher (SMTP verification) | `REACHER_URL` | builtin verifier: syntax → role → disposable → MX → SMTP RCPT probe |
| DNS engine (SPF/DKIM/DMARC/BIMI/ARC + DNSBL) | always real (Node `dns`) | — |
| Rspamd | `RSPAMD_URL` | ↓ order below |
| SpamAssassin (spamd protocol) | `SPAMASSASSIN_URL` | ↓ |
| Heuristic spam scorer | always available | — |
| EML analyzer + HappyDeliver-style A–F grader | always available | — |
| Seed inbox sending | `SMTP_HOST`… | simulated placement results |

## API

```js
import {
  verifyEmail,      // full pre-send pipeline for one address
  checkDns,         // SPF/DKIM/DMARC/MX/BIMI evaluation for a domain
  spamScore,        // {engine, score, verdict, rules[]}
  parseEml,         // headers / MIME tree / links / auth results
  analyzeDeliverability, // graded A–F report (HappyDeliver model)
  sendViaSmtp,      // real relay when configured, simulated otherwise
} from "@melaj/engines";
```
