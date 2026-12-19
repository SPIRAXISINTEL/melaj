export { verifyEmail } from "./verify.js";
export { checkDns } from "./dns.js";
export { spamScore, heuristicScore } from "./spam.js";
export { parseEml, guessPlacement } from "./eml.js";
export { analyzeDeliverability, gradeFromScore } from "./report.js";
export { sendViaSmtp, smtpConfigured } from "./smtp.js";
export { injectTracking, signCid, verifyCidSig, PIXEL_GIF, PIXEL_PATH } from "./tracking.js";
export { ROLE_ACCOUNTS, DISPOSABLE_DOMAINS, SHORTENERS } from "./lists.js";
