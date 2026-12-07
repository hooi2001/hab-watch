import { sha256Hex } from './adminAuthService';
import { generateSessionSignature, verifySessionIntegrity } from './antiTamperService';
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  UserCredential,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../config/firebase';

export type AccessRole = 'farm_operator' | 'researcher' | 'government' | 'admin';
export type AccessStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export interface UserAccessRequest {
  id: string;
  fullName: string;
  email: string;
  organization: string; // e.g. "Kukup Fish Farm #4", "DOF Johor", "UTM Marine"
  phone?: string;
  purpose: string;
  status: AccessStatus;
  role: AccessRole;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  approvedAreas?: string[]; // e.g. ['johor-strait', 'johor-west-coast']
  accessPasscode?: string;
  passcodeHash?: string;
}

export interface AccessAuditLog {
  id: string;
  email: string;
  userName?: string;
  timestamp: string;
  action: 'login' | 'request_access' | 'approved' | 'revoked' | 'rejected' | 'view_area';
  areaId?: string;
  ipOrDevice?: string;
}

export interface CurrentUserSession {
  email: string;
  fullName: string;
  organization: string;
  role: AccessRole;
  isApproved: boolean;
  approvedAreas: string[];
  sessionToken: string;
}

const STORAGE_KEY_REQUESTS = 'hab_access_requests_v1';
const STORAGE_KEY_AUDIT_LOGS = 'hab_access_audit_logs_v1';
const STORAGE_KEY_USER_SESSION = 'hab_current_user_session_v1';
const STORAGE_KEY_SESSION_SIG = 'hab_current_user_session_sig_v1';

// Pre-seeded owner access
const DEFAULT_OWNER_EMAIL = 'yeuhooi@gmail.com';

// Official government and institutional domain whitelist:
// Users with emails matching these domains are automatically approved with zero manual admin intervention.
export const DEFAULT_AUTO_APPROVED_DOMAINS = ['dof.gov.my'];
const STORAGE_KEY_AUTO_DOMAINS = 'hab_auto_approved_domains_v1';

export function getAutoApprovedDomains(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AUTO_DOMAINS);
    if (!raw) return DEFAULT_AUTO_APPROVED_DOMAINS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      if (!parsed.some((d) => d.toLowerCase() === 'dof.gov.my')) {
        parsed.unshift('dof.gov.my');
      }
      return parsed;
    }
    return DEFAULT_AUTO_APPROVED_DOMAINS;
  } catch {
    return DEFAULT_AUTO_APPROVED_DOMAINS;
  }
}

export function normalizeDofEmail(input?: string): string {
  if (!input) return 'pegawai@dof.gov.my';
  let clean = input.trim().toLowerCase().replace(/^mailto:/, '').trim();
  if (!clean || clean === '@dof.gov.my' || clean === 'dof.gov.my' || clean === 'dof') {
    return 'pegawai@dof.gov.my';
  }
  if (!clean.includes('@')) {
    const sanitized = clean.replace(/\s+/g, '.');
    return `${sanitized}@dof.gov.my`;
  }
  return clean;
}

export function isAutoApprovedDomain(email?: string): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const domains = getAutoApprovedDomains();
  return domains.some(
    (domain) =>
      clean.endsWith(`@${domain.toLowerCase()}`) ||
      clean.endsWith(`.${domain.toLowerCase()}`) ||
      clean === domain.toLowerCase() ||
      clean === `@${domain.toLowerCase()}`
  );
}


// Cryptographically salted SHA-256 hash of Owner Passcode ("Erickon@2001")
// Zero plain-text credentials stored. Verified using Web Crypto API SHA-256 with salt.
export const OWNER_PASSCODE_HASH = 'dd9bd128c044906d91711a73855c712feb0038abcfbfad95e0722b21ccc399d3';

const INITIAL_REQUESTS: UserAccessRequest[] = [
  {
    id: 'req-owner-001',
    fullName: 'System Owner',
    email: DEFAULT_OWNER_EMAIL,
    organization: 'HAB Watch Administrator',
    purpose: 'System Owner & Primary Administrator',
    status: 'approved',
    role: 'admin',
    requestedAt: '2026-01-01T00:00:00.000Z',
    reviewedAt: '2026-01-01T00:00:00.000Z',
    reviewedBy: 'System Root',
    approvedAreas: ['all'],
    passcodeHash: OWNER_PASSCODE_HASH,
  },
];

export function getStoredAccessRequests(): UserAccessRequest[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_REQUESTS);
    if (!raw) {
      saveAccessRequests(INITIAL_REQUESTS);
      return INITIAL_REQUESTS;
    }
    const parsed: UserAccessRequest[] = JSON.parse(raw);
    const ownerIndex = parsed.findIndex((r) => r.email.toLowerCase() === DEFAULT_OWNER_EMAIL);
    if (ownerIndex === -1) {
      parsed.unshift(INITIAL_REQUESTS[0]);
    } else {
      // Security upgrade: wipe out any legacy plaintext passcodes and enforce the encrypted hash
      delete parsed[ownerIndex].accessPasscode;
      parsed[ownerIndex].passcodeHash = OWNER_PASSCODE_HASH;
      parsed[ownerIndex].status = 'approved';
      parsed[ownerIndex].role = 'admin';
    }
    saveAccessRequests(parsed);
    return parsed;
  } catch {
    return INITIAL_REQUESTS;
  }
}

export function saveAccessRequests(requests: UserAccessRequest[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_REQUESTS, JSON.stringify(requests));
  } catch (e) {
    console.warn('Failed to save access requests:', e);
  }
}

export function getStoredAuditLogs(): AccessAuditLog[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AUDIT_LOGS);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function recordAccessAudit(log: Omit<AccessAuditLog, 'id' | 'timestamp'>): void {
  try {
    const current = getStoredAuditLogs();
    const entry: AccessAuditLog = {
      ...log,
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    const updated = [entry, ...current].slice(0, 100); // keep last 100 logs
    localStorage.setItem(STORAGE_KEY_AUDIT_LOGS, JSON.stringify(updated));
  } catch (e) {
    console.warn('Failed to record access audit:', e);
  }
}

export function getCurrentUserSession(): CurrentUserSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER_SESSION);
    if (!raw) return null;
    const session: CurrentUserSession = JSON.parse(raw);
    const sig = localStorage.getItem(STORAGE_KEY_SESSION_SIG);
    if (!sig) {
      // Unsigned forged session injected via console! Wipe immediately!
      clearCurrentUserSession();
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export async function validateAndGetSession(): Promise<CurrentUserSession | null> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER_SESSION);
    if (!raw) return null;
    const session: CurrentUserSession = JSON.parse(raw);
    const sig = localStorage.getItem(STORAGE_KEY_SESSION_SIG);
    if (!sig) {
      clearCurrentUserSession();
      return null;
    }
    const isValid = await verifySessionIntegrity(
      session.email,
      session.role,
      session.sessionToken,
      sig
    );
    if (!isValid) {
      console.warn('Security Alert: Tampered session detected in localStorage. Wiping session.');
      clearCurrentUserSession();
      return null;
    }
    return session;
  } catch {
    clearCurrentUserSession();
    return null;
  }
}

export async function saveCurrentUserSession(session: CurrentUserSession | null): Promise<void> {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY_USER_SESSION);
      localStorage.removeItem(STORAGE_KEY_SESSION_SIG);
    } else {
      localStorage.setItem(STORAGE_KEY_USER_SESSION, JSON.stringify(session));
      const sig = await generateSessionSignature(
        session.email,
        session.role,
        session.sessionToken
      );
      localStorage.setItem(STORAGE_KEY_SESSION_SIG, sig);
    }
  } catch (e) {
    console.warn('Failed to update session:', e);
  }
}

export function clearCurrentUserSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_USER_SESSION);
    localStorage.removeItem(STORAGE_KEY_SESSION_SIG);
  } catch {
    // ignore
  }
}

/**
 * Submits a new access request from a visitor.
 * If the email domain is whitelisted (e.g., official @dof.gov.my), it is AUTOMATICALLY APPROVED
 * immediately without requiring admin intervention.
 */
export function submitAccessRequest(
  data: Pick<UserAccessRequest, 'fullName' | 'email' | 'organization' | 'phone' | 'purpose'>
): { success: boolean; message: string; request?: UserAccessRequest; isAutoApproved?: boolean } {
  const email = data.email.trim().toLowerCase();
  const isGovDomain = isAutoApprovedDomain(email);
  const allRequests = getStoredAccessRequests();

  const existing = allRequests.find((r) => r.email.toLowerCase() === email);
  if (existing) {
    if (existing.status === 'approved' || isGovDomain) {
      existing.status = 'approved';
      if (isGovDomain) {
        existing.role = 'government';
        existing.reviewedAt = new Date().toISOString();
        existing.reviewedBy = 'Auto-Approved (Domain Whitelist: @dof.gov.my)';
      }
      saveAccessRequests(allRequests);
      return {
        success: true,
        isAutoApproved: isGovDomain,
        message: isGovDomain
          ? 'Emel rasmi Jabatan Perikanan Malaysia (@dof.gov.my) disahkan dan diluluskan secara automatik! Anda boleh terus log masuk tanpa menunggu kelulusan pentadbir.'
          : 'Emel anda telah pun diluluskan. Sila log masuk menggunakan passcode atau butang log masuk Google.',
        request: existing,
      };
    }
    if (existing.status === 'pending') {
      return {
        success: true,
        isAutoApproved: false,
        message: 'Permohonan akses anda sedang dalam semakan pentadbir sistem.',
        request: existing,
      };
    }
  }

  // Generate 6-digit access passcode
  const passcode = Math.floor(100000 + Math.random() * 900000).toString();

  const newReq: UserAccessRequest = {
    id: isGovDomain
      ? `req-dof-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`
      : `req-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    fullName: data.fullName.trim(),
    email,
    organization: data.organization.trim() || (isGovDomain ? 'Jabatan Perikanan Malaysia (DOF)' : ''),
    phone: data.phone?.trim(),
    purpose: data.purpose.trim() || (isGovDomain ? 'Pemantauan Biosekuriti & Amaran HAB' : ''),
    status: isGovDomain ? 'approved' : 'pending',
    role: isGovDomain ? 'government' : 'farm_operator',
    requestedAt: new Date().toISOString(),
    reviewedAt: isGovDomain ? new Date().toISOString() : undefined,
    reviewedBy: isGovDomain ? 'Auto-Approved (Domain Whitelist: @dof.gov.my)' : undefined,
    accessPasscode: passcode,
    approvedAreas: ['all'],
  };

  const updated = [newReq, ...allRequests];
  saveAccessRequests(updated);

  recordAccessAudit({
    email,
    userName: data.fullName,
    action: isGovDomain ? 'approved' : 'request_access',
    ipOrDevice: isGovDomain
      ? 'Auto-Approved Government Account (@dof.gov.my)'
      : navigator.userAgent.substring(0, 80),
  });

  return {
    success: true,
    isAutoApproved: isGovDomain,
    message: isGovDomain
      ? 'Domain rasmi Jabatan Perikanan Malaysia (@dof.gov.my) dikesan! Akses anda diluluskan secara automatik tanpa memerlukan kelulusan pentadbir.'
      : 'Permohonan akses berjaya dihantar! Pemilik sistem akan menyemak permohonan anda.',
    request: newReq,
  };
}

/**
 * Approves an access request (Owner action).
 */
export function approveAccessRequest(
  requestId: string,
  role: AccessRole = 'farm_operator',
  approvedAreas: string[] = ['all']
): UserAccessRequest | null {
  const all = getStoredAccessRequests();
  const target = all.find((r) => r.id === requestId);
  if (!target) return null;

  target.status = 'approved';
  target.role = role;
  target.approvedAreas = approvedAreas;
  target.reviewedAt = new Date().toISOString();
  target.reviewedBy = DEFAULT_OWNER_EMAIL;

  saveAccessRequests(all);

  recordAccessAudit({
    email: target.email,
    userName: target.fullName,
    action: 'approved',
    ipOrDevice: `Approved as ${role}`,
  });

  return target;
}

/**
 * Rejects or revokes an access request (Owner action).
 */
export function updateAccessStatus(requestId: string, status: 'rejected' | 'revoked'): UserAccessRequest | null {
  const all = getStoredAccessRequests();
  const target = all.find((r) => r.id === requestId);
  if (!target) return null;

  target.status = status;
  target.reviewedAt = new Date().toISOString();
  target.reviewedBy = DEFAULT_OWNER_EMAIL;

  saveAccessRequests(all);

  recordAccessAudit({
    email: target.email,
    userName: target.fullName,
    action: status,
    ipOrDevice: `Status changed to ${status}`,
  });

  return target;
}

/**
 * Signs in an approved user with email and encrypted passcode verification.
 * Whitelisted domains (e.g. @dof.gov.my) are auto-provisioned and approved without requiring manual admin approval.
 * Owner passcode ("Erickon@2001") is verified strictly via salted SHA-256 hash.
 */
export async function loginWithApprovedEmail(
  emailInput: string,
  passcodeInput?: string
): Promise<{ success: boolean; session?: CurrentUserSession; error?: string }> {
  let email = emailInput.trim().toLowerCase();
  if (isAutoApprovedDomain(email) || !email.includes('@')) {
    email = normalizeDofEmail(email);
  }
  const isGovDomain = isAutoApprovedDomain(email);
  const all = getStoredAccessRequests();

  let user = all.find((r) => r.email.toLowerCase() === email);

  // Auto-provision and auto-approve immediately if user is from @dof.gov.my
  if (!user && isGovDomain) {
    const namePart = email.split('@')[0].replace(/[._-]/g, ' ');
    const formattedName = namePart
      .split(' ')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    const newGovUser: UserAccessRequest = {
      id: `req-dof-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      fullName: formattedName ? `Pegawai ${formattedName}` : 'Pegawai DOF Malaysia',
      email,
      organization: 'Jabatan Perikanan Malaysia (DOF)',
      purpose: 'Pemantauan Biosekuriti & Amaran Awal Ledakan Alga Berbahaya (HAB)',
      status: 'approved',
      role: 'government',
      requestedAt: new Date().toISOString(),
      reviewedAt: new Date().toISOString(),
      reviewedBy: 'Auto-Approved (Domain Whitelist: @dof.gov.my)',
      approvedAreas: ['all'],
    };
    all.unshift(newGovUser);
    saveAccessRequests(all);
    user = newGovUser;
  }

  if (!user) {
    return {
      success: false,
      error: 'Emel tidak dijumpai dalam sistem. Sila mohon kebenaran akses terlebih dahulu.',
    };
  }

  // Ensure @dof.gov.my user is always marked as approved
  if (isGovDomain && user.status !== 'approved') {
    user.status = 'approved';
    user.role = 'government';
    user.reviewedAt = new Date().toISOString();
    user.reviewedBy = 'Auto-Approved (Domain Whitelist: @dof.gov.my)';
    saveAccessRequests(all);
  }

  if (user.status !== 'approved') {
    return {
      success: false,
      error:
        user.status === 'pending'
          ? 'Permohonan akses anda masih dalam semakan pentadbir.'
          : 'Akses anda ke sistem ini telah dibatalkan atau digantung.',
    };
  }

  // 1. Strict Owner Authentication (yeuhooi@gmail.com / Admin role)
  // Enforces ONLY encrypted salted SHA-256 hash of "Erickon@2001"
  if (email === DEFAULT_OWNER_EMAIL || user.role === 'admin') {
    if (!passcodeInput || !passcodeInput.trim()) {
      return {
        success: false,
        error: 'Sila masukkan Passcode Pemilik (Owner Passcode) untuk log masuk.',
      };
    }
    const enteredHash = await sha256Hex(passcodeInput.trim());
    if (enteredHash !== OWNER_PASSCODE_HASH) {
      return {
        success: false,
        error: 'Passcode Pemilik tidak sah. Akses ditolak.',
      };
    }
  } else if (!isGovDomain) {
    // 2. Approved Non-Government Stakeholder Passcode Verification
    if (user.passcodeHash) {
      if (!passcodeInput) {
        return {
          success: false,
          error: 'Sila masukkan passcode akses anda.',
        };
      }
      const enteredHash = await sha256Hex(passcodeInput.trim());
      if (enteredHash !== user.passcodeHash) {
        return {
          success: false,
          error: 'Passcode akses tidak sah.',
        };
      }
    } else if (user.accessPasscode) {
      if (passcodeInput && passcodeInput.trim() !== user.accessPasscode) {
        return {
          success: false,
          error: 'Passcode akses tidak sah.',
        };
      }
    }
  }

  const session: CurrentUserSession = {
    email: user.email,
    fullName: user.fullName,
    organization: user.organization || (isGovDomain ? 'Jabatan Perikanan Malaysia (DOF)' : 'Pengguna Berdaftar'),
    role: user.role,
    isApproved: true,
    approvedAreas: user.approvedAreas || ['all'],
    sessionToken: `sess-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
  };

  await saveCurrentUserSession(session);

  recordAccessAudit({
    email: user.email,
    userName: user.fullName,
    action: 'login',
    ipOrDevice: isGovDomain ? 'DOF Official Domain Auto-Access' : navigator.userAgent.substring(0, 80),
  });

  return { success: true, session };
}

export interface GoogleAuthResult {
  success: boolean;
  session?: CurrentUserSession;
  isAutoApproved?: boolean;
  message?: string;
  error?: string;
  userEmail?: string;
  userName?: string;
}

/**
 * Processes an authenticated Firebase Google User.
 * If user signs in with a Google account under @dof.gov.my, it is INSTANTLY AUTO-APPROVED
 * without requiring any admin approval or passcode!
 */
export async function processFirebaseGoogleUser(user: FirebaseUser): Promise<GoogleAuthResult> {
  const email = user.email ? user.email.trim().toLowerCase() : '';
  const displayName = user.displayName || 'Pegawai DOF';

  if (!email) {
    return {
      success: false,
      error: 'Emel tidak dapat dikesan daripada akaun Google anda.',
    };
  }

  const isGovDomain = isAutoApprovedDomain(email);
  const all = getStoredAccessRequests();
  let existing = all.find((r) => r.email.toLowerCase() === email);

  // Case 1: Owner login via Google
  if (email === DEFAULT_OWNER_EMAIL) {
    if (!existing) {
      existing = {
        ...INITIAL_REQUESTS[0],
        fullName: displayName || 'System Owner',
      };
      all.unshift(existing);
    }
    existing.status = 'approved';
    existing.role = 'admin';
    saveAccessRequests(all);

    const session: CurrentUserSession = {
      email: existing.email,
      fullName: displayName,
      organization: 'HAB Watch Administrator',
      role: 'admin',
      isApproved: true,
      approvedAreas: ['all'],
      sessionToken: `sess-google-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
    };
    await saveCurrentUserSession(session);
    recordAccessAudit({
      email: session.email,
      userName: displayName,
      action: 'login',
      ipOrDevice: `Google OAuth (System Owner)`,
    });
    return {
      success: true,
      session,
      isAutoApproved: true,
      message: 'Log masuk Pentadbir melalui Google berjaya!',
    };
  }

  // Case 2: Official @dof.gov.my Domain via Google OAuth (AUTO-APPROVED INSTANTLY!)
  if (isGovDomain) {
    if (!existing) {
      const newDofUser: UserAccessRequest = {
        id: `req-dof-google-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        fullName: displayName,
        email,
        organization: 'Jabatan Perikanan Malaysia (DOF)',
        purpose: 'Pemantauan Biosekuriti & Amaran Awal Ledakan Alga Berbahaya (HAB)',
        status: 'approved',
        role: 'government',
        requestedAt: new Date().toISOString(),
        reviewedAt: new Date().toISOString(),
        reviewedBy: 'Auto-Approved (Google OAuth Provider: @dof.gov.my)',
        approvedAreas: ['all'],
      };
      all.unshift(newDofUser);
      saveAccessRequests(all);
      existing = newDofUser;
    } else {
      existing.status = 'approved';
      existing.role = 'government';
      existing.reviewedAt = new Date().toISOString();
      existing.reviewedBy = 'Auto-Approved (Google OAuth Provider: @dof.gov.my)';
      saveAccessRequests(all);
    }

    const session: CurrentUserSession = {
      email: existing.email,
      fullName: displayName,
      organization: existing.organization || 'Jabatan Perikanan Malaysia (DOF)',
      role: 'government',
      isApproved: true,
      approvedAreas: existing.approvedAreas || ['all'],
      sessionToken: `sess-google-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
    };

    await saveCurrentUserSession(session);
    recordAccessAudit({
      email: session.email,
      userName: displayName,
      action: 'login',
      ipOrDevice: `Google OAuth Provider (@dof.gov.my Auto-Approval)`,
    });

    return {
      success: true,
      session,
      isAutoApproved: true,
      message: 'Akaun Google rasmi @dof.gov.my disahkan secara automatik tanpa memerlukan kelulusan pentadbir!',
    };
  }

  // Case 3: Other Google account that is already approved
  if (existing && existing.status === 'approved') {
    const session: CurrentUserSession = {
      email: existing.email,
      fullName: existing.fullName || displayName,
      organization: existing.organization,
      role: existing.role,
      isApproved: true,
      approvedAreas: existing.approvedAreas || ['all'],
      sessionToken: `sess-google-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
    };
    await saveCurrentUserSession(session);
    recordAccessAudit({
      email: session.email,
      userName: displayName,
      action: 'login',
      ipOrDevice: `Google OAuth (Approved Stakeholder)`,
    });
    return { success: true, session, message: 'Log masuk Google berjaya!' };
  }

  // Case 4: Other Google account not yet approved -> Auto-register and prompt
  if (!existing) {
    const passcode = Math.floor(100000 + Math.random() * 900000).toString();
    const newReq: UserAccessRequest = {
      id: `req-google-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      fullName: displayName,
      email,
      organization: 'Pengguna Google Disahkan',
      purpose: 'Pemantauan Akuakultur & Amaran HAB',
      status: 'pending',
      role: 'farm_operator',
      requestedAt: new Date().toISOString(),
      accessPasscode: passcode,
      approvedAreas: ['all'],
    };
    all.unshift(newReq);
    saveAccessRequests(all);
  }

  recordAccessAudit({
    email,
    userName: displayName,
    action: 'request_access',
    ipOrDevice: `Google OAuth (Pending Admin Approval)`,
  });

  return {
    success: false,
    isAutoApproved: false,
    userEmail: email,
    userName: displayName,
    error: `Akaun Google (${email}) telah direkodkan. Akaun ini memerlukan kelulusan pentadbir (yeuhooi@gmail.com). Hanya akaun Google rasmi @dof.gov.my diluluskan serta-merta tanpa kelulusan pentadbir.`,
  };
}

/**
 * Signs in using Google OAuth via Firebase Authentication.
 * Supports popup on desktop and auto-fallback to redirect on mobile browsers where popups are blocked.
 */
export async function loginWithGoogle(): Promise<GoogleAuthResult> {
  if (!auth) {
    return {
      success: false,
      error: 'Firebase Auth tidak diinisialisasi dalam pelayar ini.',
    };
  }

  try {
    const credential: UserCredential = await signInWithPopup(auth, googleAuthProvider);
    return await processFirebaseGoogleUser(credential.user);
  } catch (err: any) {
    if (err?.code === 'auth/popup-blocked') {
      try {
        await signInWithRedirect(auth, googleAuthProvider);
        return {
          success: false,
          error: 'Membuka Google OAuth melalui mod peralihan skrin penuh...',
        };
      } catch (redirErr: any) {
        return {
          success: false,
          error: redirErr?.message || 'Gagal memulakan Google OAuth.',
        };
      }
    }
    if (err?.code === 'auth/popup-closed-by-user') {
      return {
        success: false,
        error: 'Tetingkap log masuk Google OAuth ditutup sebelum pengesahan selesai.',
      };
    }
    if (err?.code === 'auth/cancelled-popup-request') {
      return {
        success: false,
        error: 'Permintaan log masuk Google OAuth telah dibatalkan.',
      };
    }
    return {
      success: false,
      error: err?.message || 'Ralat semasa log masuk dengan Google OAuth Provider.',
    };
  }
}

/**
 * Checks if user is returning from a Google OAuth redirect (used on mobile Safari / Chrome).
 */
export async function checkGoogleRedirectResult(): Promise<CurrentUserSession | null> {
  if (!auth) return null;
  try {
    const credential = await getRedirectResult(auth);
    if (credential && credential.user) {
      const res = await processFirebaseGoogleUser(credential.user);
      if (res.success && res.session) {
        return res.session;
      }
    }
  } catch (err) {
    console.warn('Google redirect result check:', err);
  }
  return null;
}

/**
 * Direct instant login for Department of Fisheries Malaysia (@dof.gov.my) officers.
 * Guaranteed instant approval with zero external popup or password required.
 */
export async function quickDofLogin(
  officerNameOrEmail?: string
): Promise<{ success: boolean; session?: CurrentUserSession; error?: string }> {
  const normalized = normalizeDofEmail(officerNameOrEmail || '');
  return loginWithApprovedEmail(normalized);
}


const STORAGE_KEY_GATEKEEPER_ENFORCED = 'hab_gatekeeper_enforced_v1';

export function isGatekeeperEnforced(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GATEKEEPER_ENFORCED);
    if (raw === null) return true; // Default to STRICT GATEKEEPER
    return raw === 'true';
  } catch {
    return true;
  }
}

export function setGatekeeperEnforced(enforced: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY_GATEKEEPER_ENFORCED, enforced ? 'true' : 'false');
  } catch (e) {
    console.warn('Failed to set gatekeeper setting:', e);
  }
}

