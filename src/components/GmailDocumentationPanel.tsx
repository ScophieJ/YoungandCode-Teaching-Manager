import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Mail, RefreshCw, Send, ShieldCheck, Unplug, AlertCircle } from 'lucide-react';
import {
  connectGmailViaPopup,
  disconnectGmailAccount,
  fetchGeminiDocumentationEmails,
  fetchGmailConnectionStatus,
  sendGmailConnectionTest,
  type GmailConnectionStatus,
  type GeminiDocumentationEmail,
} from '../lib/integrationService';

export function GmailDocumentationPanel() {
  const [status, setStatus] = useState<GmailConnectionStatus | null>(null);
  const [messages, setMessages] = useState<GeminiDocumentationEmail[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'connect' | 'sync' | 'disconnect' | 'test' | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setStatus(await fetchGmailConnectionStatus());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Gmail connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refreshStatus(); }, [refreshStatus]);

  const connect = async () => {
    setBusy('connect'); setError(''); setNotice('');
    try {
      const result = await connectGmailViaPopup();
      if (!result.ok) throw new Error(result.message);
      setNotice(result.message);
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect Gmail.');
    } finally { setBusy(null); }
  };

  const sync = async () => {
    setBusy('sync'); setError(''); setNotice('');
    try {
      const result = await fetchGeminiDocumentationEmails();
      setMessages(result.messages);
      setNotice(`Retrieved ${result.messages.length} possible documentation email(s) from ${result.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retrieve documentation emails.');
    } finally { setBusy(null); }
  };

  const disconnect = async () => {
    if (!window.confirm('Disconnect this Gmail account from your ZetaHub teacher profile?')) return;
    setBusy('disconnect'); setError(''); setNotice('');
    try {
      await disconnectGmailAccount();
      setMessages([]);
      setNotice('Your Gmail account has been disconnected from this teacher profile.');
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disconnect Gmail.');
    } finally { setBusy(null); }
  };

  const sendTest = async () => {
    setBusy('test'); setError(''); setNotice('');
    try {
      const result = await sendGmailConnectionTest();
      setNotice(`Test email sent from your connected Gmail account to ${result.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send test email.');
    } finally { setBusy(null); }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#14192B] p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center shrink-0"><Mail className="w-5 h-5" /></div>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold text-slate-900 dark:text-white">Your Gmail documentation inbox</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">Connect the Google account that receives your Gemini class documentation. This connection belongs only to your signed-in teacher profile.</p>
          </div>
          {status?.connected && <span className="text-xs font-semibold rounded-full px-2.5 py-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">Connected</span>}
        </div>

        {loading ? <div className="text-sm text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Checking connection…</div> : (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-4">
            {status?.connected ? (
              <>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{status.email}</p>
                <p className="text-xs text-slate-500 mt-1">Connected to this teacher account only.</p>
              </>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300">No Gmail account is connected to this teacher profile yet.</p>
            )}
          </div>
        )}

        {status && !status.configured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 p-3 text-sm text-amber-800 dark:text-amber-200">
            Server setup is still required: {status.requiredEnvVars.join(', ')}.
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {!status?.connected ? (
            <button type="button" onClick={() => void connect()} disabled={busy !== null || loading || !status?.configured} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold bg-[#6D28D9] text-white disabled:opacity-50">
              {busy === 'connect' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Connect my Gmail
            </button>
          ) : (
            <>
              <button type="button" onClick={() => void sync()} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold bg-[#6D28D9] text-white disabled:opacity-50">
                {busy === 'sync' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Retrieve documentation
              </button>
              <button type="button" onClick={() => void sendTest()} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-50">
                {busy === 'test' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send test email
              </button>
              <button type="button" onClick={() => void disconnect()} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold border border-red-200 text-red-700 dark:border-red-900 dark:text-red-300 disabled:opacity-50">
                {busy === 'disconnect' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unplug className="w-4 h-4" />} Disconnect
              </button>
            </>
          )}
        </div>
      </section>

      {notice && <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" />{notice}</div>}
      {error && <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-3 text-sm text-red-700 dark:text-red-200 flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" />{error}</div>}

      {messages.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2"><h3 className="font-bold text-slate-900 dark:text-white">Retrieved email preview</h3><span className="text-xs text-slate-500">{messages.length} messages</span></div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-900 p-3 text-xs text-blue-800 dark:text-blue-200 flex items-start gap-2"><ShieldCheck className="w-4 h-4 shrink-0" />These are previews only. They have not yet been filed into student documentation or used to generate daily reports.</div>
          {messages.map((message) => (
            <article key={message.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#14192B] p-4 space-y-2">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">{message.subject || 'No subject'}</h4>
              <p className="text-xs text-slate-500">{message.from} · {message.date}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words">{(message.body || message.snippet).slice(0, 1800)}</p>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
