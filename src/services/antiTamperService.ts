/**
 * Anti-Tampering, Anti-DevTools, and Session Cryptographic Integrity Guard.
 * Protects proprietary scientific models, prevents memory injection in DevTools,
 * and seals sessions against manual localStorage forgery.
 */

import { sha256Hex } from './adminAuthService';

const INTEGRITY_SALT = 'hab_security_tamper_seal_2026_';

/**
 * Generates an encrypted cryptographic integrity signature for a session.
 */
export async function generateSessionSignature(
  email: string,
  role: string,
  token: string
): Promise<string> {
  const payload = `${INTEGRITY_SALT}:${email.trim().toLowerCase()}:${role}:${token}`;
  return await sha256Hex(payload);
}

/**
 * Validates whether a stored session matches its cryptographic signature.
 * Prevents hackers from manually injecting `{ isApproved: true }` in localStorage via Console.
 */
export async function verifySessionIntegrity(
  email: string,
  role: string,
  token: string,
  claimedSignature: string
): Promise<boolean> {
  if (!claimedSignature) return false;
  const expected = await generateSessionSignature(email, role, token);
  return expected === claimedSignature;
}

/**
 * Initializes client-side anti-tamper shields:
 * 1. Blocks F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+Shift+C, Ctrl+U.
 * 2. Blocks right-click context menu inspection on protected screens.
 * 3. Detects developer console debugger opening and enforces session security.
 */
export function initAntiTamperShield(options?: {
  onDevToolsDetected?: () => void;
  enableDevToolsDetection?: boolean;
}): () => void {
  if (typeof window === 'undefined') return () => {};

  // 1. Keyboard Shortcut Blocker
  const handleKeyDown = (e: KeyboardEvent) => {
    // F12
    if (e.key === 'F12' || e.keyCode === 123) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }

    // Ctrl+Shift+I (Inspect), Ctrl+Shift+J (Console), Ctrl+Shift+C (Element Selector)
    if (e.ctrlKey && e.shiftKey) {
      const k = e.key.toUpperCase();
      if (k === 'I' || k === 'J' || k === 'C') {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    }

    // Mac shortcuts: Cmd+Option+I, Cmd+Option+J, Cmd+Option+C
    if (e.metaKey && e.altKey) {
      const k = e.key.toUpperCase();
      if (k === 'I' || k === 'J' || k === 'C') {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    }

    // Ctrl+U (View Source)
    if ((e.ctrlKey || e.metaKey) && (e.key === 'u' || e.key === 'U')) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
  };

  // 2. Right-click context menu blocker
  const handleContextMenu = (e: MouseEvent) => {
    // Prevents "Inspect Element" via right click
    e.preventDefault();
    return false;
  };

  window.addEventListener('keydown', handleKeyDown, true);
  window.addEventListener('contextmenu', handleContextMenu, true);

  // 3. DevTools opening detection loop (timing threshold)
  let checkInterval: any = null;
  if (options?.enableDevToolsDetection) {
    checkInterval = setInterval(() => {
      const threshold = 160;
      const widthDiff = window.outerWidth - window.innerWidth > threshold;
      const heightDiff = window.outerHeight - window.innerHeight > threshold;

      if (widthDiff || heightDiff) {
        if (options.onDevToolsDetected) {
          options.onDevToolsDetected();
        }
      }
    }, 1500);
  }

  return () => {
    window.removeEventListener('keydown', handleKeyDown, true);
    window.removeEventListener('contextmenu', handleContextMenu, true);
    if (checkInterval) clearInterval(checkInterval);
  };
}
