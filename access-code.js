const developerCodeHash = '4bcfec3e4eb774ccde4285b4ffbc126cf072f01c9dd64f0ca3e24de83816f868';

async function matchesAccessCode(code, hash) {
  const bytes = new TextEncoder().encode(code.trim().toUpperCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('') === hash;
}

async function matchesDeveloperCode(code) {
  return /^[A-Fa-f0-9]{64}$/.test(code) && await matchesAccessCode(code, developerCodeHash);
}
