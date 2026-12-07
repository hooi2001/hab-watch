import React, { useState, useEffect } from 'react';
import { Language } from '../types/hab';
import {
  UserAccessRequest,
  AccessAuditLog,
  getStoredAccessRequests,
  getStoredAuditLogs,
  approveAccessRequest,
  updateAccessStatus,
  saveAccessRequests,
  AccessRole,
  isGatekeeperEnforced,
  setGatekeeperEnforced,
  isAutoApprovedDomain,
} from '../services/accessControlService';
import {
  ShieldCheck,
  X,
  UserCheck,
  UserX,
  Trash2,
  Clock,
  Building,
  Mail,
  KeyRound,
  Filter,
  CheckCircle2,
  AlertTriangle,
  History,
  Activity,
  Lock,
  Unlock,
} from 'lucide-react';

interface AccessManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

export const AccessManagementModal: React.FC<AccessManagementModalProps> = ({
  isOpen,
  onClose,
  lang,
}) => {
  const isMalay = lang === 'bm';
  const [requests, setRequests] = useState<UserAccessRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AccessAuditLog[]>([]);
  const [activeTab, setActiveTab] = useState<'requests' | 'audit'>('requests');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'revoked'>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [gatekeeperStrict, setGatekeeperStrict] = useState<boolean>(() => isGatekeeperEnforced());

  useEffect(() => {
    if (isOpen) {
      setRequests(getStoredAccessRequests());
      setAuditLogs(getStoredAuditLogs());
      setGatekeeperStrict(isGatekeeperEnforced());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleApprove = (id: string, role: AccessRole = 'farm_operator') => {
    const updated = approveAccessRequest(id, role);
    if (updated) {
      setRequests(getStoredAccessRequests());
      setAuditLogs(getStoredAuditLogs());
      setFeedback(isMalay ? `Akses diluluskan untuk ${updated.fullName} (Kod: ${updated.accessPasscode})` : `Access approved for ${updated.fullName} (Passcode: ${updated.accessPasscode})`);
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const handleRevoke = (id: string) => {
    const updated = updateAccessStatus(id, 'revoked');
    if (updated) {
      setRequests(getStoredAccessRequests());
      setAuditLogs(getStoredAuditLogs());
      setFeedback(isMalay ? `Akses dibatalkan untuk ${updated.fullName}` : `Access revoked for ${updated.fullName}`);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleDelete = (id: string) => {
    if (window.confirm(isMalay ? 'Padamkan rekod permohonan ini?' : 'Delete this access request record?')) {
      const all = getStoredAccessRequests().filter((r) => r.id !== id);
      saveAccessRequests(all);
      setRequests(all);
    }
  };

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const approvedCount = requests.filter((r) => r.status === 'approved').length;

  const filteredRequests = requests.filter((r) => {
    if (statusFilter === 'all') return true;
    return r.status === statusFilter;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-4xl w-full max-h-[90vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950/70 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>{isMalay ? 'Pengurusan Akses Pengguna & Audit Keselamatan' : 'User Access Management & Security Audit'}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700">
                  Owner Portal
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                {isMalay
                  ? 'Kawal siapa yang boleh mengakses sistem, luluskan permohonan emel, dan pantau log aktiviti.'
                  : 'Control system authorization, approve incoming emails, and audit real-time access history.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Gatekeeper Global Enforcement Toggle */}
            <div className="hidden sm:flex items-center gap-2 bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-700/80">
              <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                {gatekeeperStrict ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-amber-300">{isMalay ? 'Gatekeeper: KUNCI KETAT' : 'Gatekeeper: STRICT'}</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="text-cyan-300">{isMalay ? 'Gatekeeper: TERBUKA' : 'Gatekeeper: OPEN'}</span>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !gatekeeperStrict;
                  setGatekeeperStrict(next);
                  setGatekeeperEnforced(next);
                  setFeedback(
                    next
                      ? (isMalay ? 'Gatekeeper Ketat: Pelawat mesti mohon kelulusan emel sebelum masuk.' : 'Strict Gatekeeper enabled: Visitors must apply for email access.')
                      : (isMalay ? 'Gatekeeper Terbuka: Pelawat boleh melihat papan pemuka awam.' : 'Permissive Gatekeeper: Visitors can view public dashboard.')
                  );
                  setTimeout(() => setFeedback(null), 4000);
                }}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  gatekeeperStrict
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                }`}
              >
                {gatekeeperStrict ? (isMalay ? 'Tukar ke Terbuka' : 'Switch to Open') : (isMalay ? 'Kunci Ketat' : 'Enforce')}
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab & Stats Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-950/60 border-b border-slate-800 text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('requests')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'requests'
                  ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{isMalay ? 'Senarai Permohonan' : 'Access Requests'}</span>
              {pendingCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-mono text-[9px] font-bold animate-pulse">
                  {pendingCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('audit')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'audit'
                  ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{isMalay ? 'Log Audit Akses' : 'Access Audit Trail'}</span>
            </button>
          </div>

          {activeTab === 'requests' && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">{isMalay ? 'Tapis:' : 'Filter:'}</span>
              <select
                value={statusFilter}
                onChange={(e: any) => setStatusFilter(e.target.value)}
                className="bg-slate-800 border border-slate-700 text-slate-200 rounded-lg px-2.5 py-1 text-xs"
              >
                <option value="all">{isMalay ? `Semua (${requests.length})` : `All (${requests.length})`}</option>
                <option value="pending">{isMalay ? `Menunggu (${pendingCount})` : `Pending (${pendingCount})`}</option>
                <option value="approved">{isMalay ? `Diluluskan (${approvedCount})` : `Approved (${approvedCount})`}</option>
                <option value="revoked">{isMalay ? 'Dibatalkan' : 'Revoked'}</option>
              </select>
            </div>
          )}
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div className="bg-emerald-950/80 border-b border-emerald-700 px-4 py-2 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Official Whitelist Info Banner */}
        <div className="mx-4 mt-3 p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-800/60 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm">🏛️</span>
            <span className="text-slate-300">
              {isMalay ? 'Domain Kelulusan Automatik: ' : 'Instant Auto-Approval Whitelist: '}
              <strong className="text-cyan-400 font-mono">@dof.gov.my</strong>
            </span>
          </div>
          <span className="text-[10px] text-emerald-400 font-mono font-bold px-2 py-0.5 rounded bg-emerald-950 border border-emerald-700 self-start sm:self-auto">
            {isMalay ? 'Akses Terus Tanpa Kelulusan' : 'Direct Access Without Approval'}
          </span>
        </div>

        {/* Content Body */}
        <div className="p-4 overflow-y-auto flex-1 text-xs space-y-4 max-h-[70vh]">
          {activeTab === 'requests' ? (
            filteredRequests.length === 0 ? (
              <div className="p-8 text-center text-slate-500 italic">
                {isMalay ? 'Tiada rekod permohonan dalam kategori ini.' : 'No access requests in this category.'}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRequests.map((req) => {
                  const isApproved = req.status === 'approved';
                  const isPending = req.status === 'pending';
                  const isRevoked = req.status === 'revoked';
                  const isDof = isAutoApprovedDomain(req.email);

                  return (
                    <div
                      key={req.id}
                      className={`p-4 rounded-xl border transition-all ${
                        isApproved
                          ? 'bg-slate-950 border-slate-800'
                          : isPending
                          ? 'bg-amber-950/30 border-amber-600/70 shadow-md ring-1 ring-amber-500/20'
                          : 'bg-rose-950/20 border-rose-900/60'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-white">{req.fullName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider ${
                                isApproved
                                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                  : isPending
                                  ? 'bg-amber-950 text-amber-300 border border-amber-600 animate-pulse'
                                  : 'bg-rose-950 text-rose-300 border border-rose-800'
                              }`}
                            >
                              {req.status}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono text-[10px] border border-slate-700">
                              {req.role}
                            </span>
                            {isDof && (
                              <span className="px-2 py-0.5 rounded-full font-mono text-[9.5px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-700 flex items-center gap-1">
                                <span>🏛️</span>
                                <span>DOF Auto-Approved</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-slate-400 font-mono text-[11px] pt-0.5">
                            <span className="flex items-center gap-1 text-slate-300">
                              <Mail className="w-3 h-3 text-cyan-400" />
                              {req.email}
                            </span>
                            <span className="flex items-center gap-1">
                              <Building className="w-3 h-3 text-slate-500" />
                              {req.organization}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-400 pt-1 italic">
                            &ldquo;{req.purpose}&rdquo;
                          </p>

                          {req.email === 'yeuhooi@gmail.com' ? (
                            <div className="pt-1.5 flex items-center gap-2 text-[11px]">
                              <span className="text-slate-400">Passcode Pemilik:</span>
                              <span className="font-mono text-[10px] bg-slate-900 px-2 py-0.5 rounded border border-emerald-800 text-emerald-400">
                                🔒 Dilindungi (SHA-256 Enkripsi Kriptografi)
                              </span>
                            </div>
                          ) : req.accessPasscode && isApproved ? (
                            <div className="pt-1.5 flex items-center gap-2 text-[11px]">
                              <span className="text-slate-400">Passcode Pengguna:</span>
                              <span className="font-mono font-bold bg-slate-900 px-2 py-0.5 rounded border border-slate-700 text-amber-400">
                                {req.accessPasscode}
                              </span>
                            </div>
                          ) : null}

                          <div className="text-[10px] text-slate-500 pt-0.5 flex items-center gap-2">
                            <span>Requested: {new Date(req.requestedAt).toLocaleDateString()}</span>
                            {req.phone && <span>• Tel: {req.phone}</span>}
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          {isPending && (
                            <>
                              <button
                                onClick={() => handleApprove(req.id, 'farm_operator')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1 shadow-md transition-all"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>{isMalay ? 'Luluskan (Penternak)' : 'Approve (Farmer)'}</span>
                              </button>
                              <button
                                onClick={() => handleApprove(req.id, 'researcher')}
                                className="px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold transition-all text-[11px]"
                              >
                                {isMalay ? 'Penyelidik' : 'Researcher'}
                              </button>
                            </>
                          )}

                          {isApproved && (
                            <button
                              onClick={() => handleRevoke(req.id)}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-rose-950/70 text-slate-300 hover:text-rose-300 border border-slate-700 transition-colors"
                            >
                              <UserX className="w-3.5 h-3.5 inline mr-1" />
                              {isMalay ? 'Gantung' : 'Revoke'}
                            </button>
                          )}

                          {isRevoked && (
                            <button
                              onClick={() => handleApprove(req.id, req.role)}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-emerald-950/70 text-slate-300 hover:text-emerald-300 border border-slate-700 transition-colors"
                            >
                              <UserCheck className="w-3.5 h-3.5 inline mr-1" />
                              {isMalay ? 'Aktifkan Semula' : 'Reactivate'}
                            </button>
                          )}

                          <button
                            onClick={() => handleDelete(req.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors"
                            title="Delete record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* Audit Log Trail */
            <div className="space-y-2">
              <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
                <span>{isMalay ? 'Log jejak aktiviti capaian masa nyata (100 transaksi terkini)' : 'Real-time access activity trail (last 100 transactions)'}</span>
                <span className="font-mono text-cyan-400 font-bold">{auditLogs.length} Records</span>
              </div>

              {auditLogs.length === 0 ? (
                <div className="p-8 text-center text-slate-500 italic">
                  {isMalay ? 'Tiada aktiviti log direkodkan lagi.' : 'No audit trail recorded yet.'}
                </div>
              ) : (
                <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 bg-slate-900 text-slate-400 text-[11px]">
                        <th className="p-2.5 font-semibold">Timestamp</th>
                        <th className="p-2.5 font-semibold">User / Email</th>
                        <th className="p-2.5 font-semibold">Action</th>
                        <th className="p-2.5 font-semibold">Details / Device</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 font-mono text-[11px]">
                      {auditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-900/50">
                          <td className="p-2.5 text-slate-400 whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="p-2.5 text-white font-semibold">
                            {log.email}
                            {log.userName && <span className="text-slate-400 font-sans block text-[10px]">{log.userName}</span>}
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                log.action === 'login'
                                  ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                  : log.action === 'approved'
                                  ? 'bg-cyan-950 text-cyan-400 border border-cyan-800'
                                  : log.action === 'revoked'
                                  ? 'bg-rose-950 text-rose-300 border border-rose-800'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-400 truncate max-w-xs">
                            {log.ipOrDevice || '--'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
