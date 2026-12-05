import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Mail, RefreshCw, Send, ShieldCheck, Unplug, AlertCircle, FileCheck2, Inbox } from 'lucide-react';
import {
  connectGmailViaPopup,
  disconnectGmailAccount,
  fetchGeminiDocumentationEmails,
  fetchGmailConnectionStatus,
  sendGmailConnectionTest,
  sendGmailReportEmail,
  analyzeCapturedActivitiesWithGemini,
  type GmailConnectionStatus,
  type GeminiDocumentationEmail,
} from '../lib/integrationService';
import { createCaptureSession, createCapturedActivity, fetchApprovedAiReportsForTeacher, fetchCapturedActivitiesForSession, fetchGmailDocumentationImports, saveGmailDocumentationImports, startClassSession, updateClassReport, updateGmailDocumentationImport, type GmailDocumentationImportRecord } from '../lib/firestoreService';
import { CapturePhase, CaptureSessionStatus, CapturedSourceType, ClassReportStatus, StudentStatus, Subject, UnderstandingLevel, type ApprovedAiReport, type Student } from '../types/teaching';

interface GmailDocumentationPanelProps { teacherId: string; students: Student[]; }
function normName(v: string) { return v.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim(); }
function suggestStudent(item: GmailDocumentationImportRecord, students: Student[]) {
  const hay = normName(item.subject + ' ' + item.body);
  const found = students.filter(s => normName(s.fullName).length >= 5 && hay.includes(normName(s.fullName)));
  return found.length === 1 ? found[0] : undefined;
}
function suggestSubject(item: GmailDocumentationImportRecord): Subject | '' {
  const t = normName(item.subject + ' ' + item.body.slice(0, 5000));
  if (/\b(mathematics|math lesson|fractions|multiplication|decimals|algebra)\b/.test(t)) return Subject.MATHEMATICS;
  if (/\b(technology|programming|coding|html|css|javascript|python|website)\b/.test(t)) return Subject.TECHNOLOGY;
  return '';
}
function emailDate(item: GmailDocumentationImportRecord) {
  const ms = Number(item.receivedAt);
  const d = ms > 0 ? new Date(ms) : new Date(item.date || item.importedAtIso);
  return Number.isNaN(d.getTime()) ? item.importedAtIso.slice(0,10) : d.toISOString().slice(0,10);
}
function emailTopic(subject: string) {
  const clean = subject.replace(/^(re:|fwd?:)\s*/i, '').replace(/\b(gemini|google meet|meeting notes|class notes|documentation)\b/gi, '').replace(/[|:–—-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (clean || 'Imported class documentation').slice(0,180);
}
export function GmailDocumentationPanel({ teacherId, students }: GmailDocumentationPanelProps) {
  const [status, setStatus] = useState<GmailConnectionStatus | null>(null);
  const [messages, setMessages] = useState<GeminiDocumentationEmail[]>([]);
  const [imports, setImports] = useState<GmailDocumentationImportRecord[]>([]);
  const [approvedReports, setApprovedReports] = useState<ApprovedAiReport[]>([]);
  const [emailedReportIds, setEmailedReportIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refreshImports = useCallback(async () => { const [saved, reports] = await Promise.all([fetchGmailDocumentationImports(teacherId), fetchApprovedAiReportsForTeacher(teacherId)]); setImports(saved); setApprovedReports(reports); }, [teacherId]);

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const next = await fetchGmailConnectionStatus();
      setStatus(next);
      if (next.connected) await refreshImports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Gmail connection.');
    } finally {
      setLoading(false);
    }
  }, [refreshImports]);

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
      const saved = await saveGmailDocumentationImports(teacherId, result.messages.map(m => ({ messageId:m.id, threadId:m.threadId, subject:m.subject, from:m.from, date:m.date, receivedAt:m.receivedAt, snippet:m.snippet, body:m.body })));
      await refreshImports();
      setNotice('Checked ' + result.messages.length + ' emails from ' + result.email + '. Saved ' + saved.saved + ' new items; ' + saved.existing + ' already existed.');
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

  const fileItem = async (item: GmailDocumentationImportRecord, studentId: string, subjectArea: Subject) => {
    const student = students.find(s => s.id === studentId && s.status === StudentStatus.ACTIVE);
    if (!student) return;
    setBusy(item.id); setError(''); setNotice('');
    try {
      const date = emailDate(item); const topic = emailTopic(item.subject);
      let reportId = item.classReportId || '';
      if (!reportId) {
        reportId = await startClassSession(teacherId, { studentId, studentName: student.fullName, subject: subjectArea, topic, sessionDate: date, durationMinutes: 0, status: ClassReportStatus.DRAFT, understandingLevel: UnderstandingLevel.UNASSESSED });
        await updateGmailDocumentationImport(item.id, { status:'pending', matchedStudentId:studentId, matchedStudentName:student.fullName, subjectArea, classReportId:reportId });
      }
      let captureId = item.captureSessionId || '';
      if (!captureId) {
        const stamp = new Date(Number(item.receivedAt) || Date.now()).toISOString();
        captureId = await createCaptureSession(teacherId, { classReportId:reportId, studentId, studentName:student.fullName, subject:subjectArea, topic, status:CaptureSessionStatus.STOPPED, selectedProviders:['gmail'], associationConfirmed:true, startedAtIso:stamp, stoppedAtIso:stamp });
        await updateGmailDocumentationImport(item.id, { status:'pending', matchedStudentId:studentId, matchedStudentName:student.fullName, subjectArea, classReportId:reportId, captureSessionId:captureId });
      }
      let activityId = item.capturedActivityId || '';
      if (!activityId) { activityId = await createCapturedActivity(teacherId, { captureSessionId:captureId, classReportId:reportId, studentId, providerId:'gmail', sourceType:CapturedSourceType.DOCUMENT, capturePhase:CapturePhase.POST_LESSON, sourceTitle:item.subject || 'Gemini class documentation', externalItemId:item.messageId, content:item.body || item.snippet, metadataSummary:'Imported from ' + item.from + '. Received ' + (item.date || date) + '. Source email ID: ' + item.messageId + '.', includedInDraft:true, capturedAtIso:new Date(Number(item.receivedAt) || Date.now()).toISOString() }); await updateGmailDocumentationImport(item.id, { status:'pending', matchedStudentId:studentId, matchedStudentName:student.fullName, subjectArea, classReportId:reportId, captureSessionId:captureId, capturedActivityId:activityId }); }
      await updateGmailDocumentationImport(item.id, { status:'filed', matchedStudentId:studentId, matchedStudentName:student.fullName, subjectArea, classReportId:reportId, captureSessionId:captureId, capturedActivityId:activityId });
      await refreshImports();
      setNotice('Saved Gemini documentation to ' + student.fullName + '’s ' + subjectArea + ' class record. Review it in Class Documentation before generating the daily report.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to file documentation. You can retry.'); await refreshImports().catch(() => undefined); }
    finally { setBusy(null); }
  };
  const prepareDailyReportDraft = async (item: GmailDocumentationImportRecord) => {
    if (!item.classReportId || !item.captureSessionId || !item.matchedStudentName || !item.subjectArea) return;
    setBusy('draft-' + item.id); setError(''); setNotice('');
    try {
      const activities = await fetchCapturedActivitiesForSession(teacherId, item.captureSessionId);
      if (activities.length === 0) throw new Error('No saved Gemini evidence was found for this class.');
      const draft = await analyzeCapturedActivitiesWithGemini({
        studentName: item.matchedStudentName,
        subject: item.subjectArea,
        topic: topicFromEmail(item.subject),
        sessionDate: emailDate(item),
        durationMinutes: 0,
        activities,
      });
      await updateClassReport(item.classReportId, {
        objectivesCovered: draft.topicsCovered,
        conceptsTaught: draft.conceptsExplained,
        activitiesCompleted: draft.activitiesPerformed,
        practicalExercisesPerformed: draft.examplesAndExercisesCompleted,
        studentParticipation: draft.studentContributionsAndResponses,
        understoodWell: draft.evidenceOfUnderstanding,
        struggledWith: draft.areasRequiringFurtherAttention,
        homeworkAssigned: draft.homeworkAndNextSteps,
        teacherObservations: draft.evidenceLimitationsNote,
      });
      setNotice('AI prepared a daily class-report draft for ' + item.matchedStudentName + '. It is saved for teacher review; it has not been approved or emailed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to prepare the daily report draft.');
    } finally { setBusy(null); }
  };

  const emailApprovedReport = async (item: GmailDocumentationImportRecord) => {
    const report = approvedReports.find(r => r.classReportId === item.classReportId && r.status === 'approved');
    if (!report) return;
    setBusy('email-' + item.id); setError(''); setNotice('');
    try {
      const sections = [
        'DAILY CLASS REPORT',
        'Student: ' + report.studentName,
        'Subject: ' + report.subject,
        'Lesson: ' + report.lessonTopic,
        'Date and duration: ' + report.dateAndDuration,
        '',
        'LEARNING OBJECTIVES COVERED',
        report.learningObjectivesCovered,
        '',
        'CONCEPTS TAUGHT',
        report.conceptsTaught,
        '',
        'ACTIVITIES AND EXERCISES',
        report.activitiesAndExercisesCompleted,
        '',
        'STUDENT PARTICIPATION',
        report.studentParticipation,
        '',
        'DEMONSTRATED UNDERSTANDING',
        report.demonstratedUnderstanding,
        '',
        'AREAS REQUIRING IMPROVEMENT',
        report.areasRequiringImprovement,
        '',
        'CHALLENGES',
        report.challengesEncountered,
        '',
        'HOMEWORK',
        report.homeworkAssigned,
        '',
        'TEACHER OBSERVATIONS',
        report.teacherObservations,
        '',
        'RECOMMENDED NEXT STEPS',
        report.recommendedNextSteps,
        '',
        'ORIGINAL GEMINI CLASS DOCUMENTATION',
        item.body || item.snippet,
      ];
      const subject = report.studentName + ' - Daily Class Report - ' + report.sessionDate;
      const result = await sendGmailReportEmail(subject, sections.join('\n'));
      setEmailedReportIds(prev => prev.includes(item.id) ? prev : [...prev, item.id]);
      setNotice('Approved daily report and original Gemini documentation emailed to ' + result.email + '.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to email the approved daily report.');
    } finally { setBusy(null); }
  };

  const ignoreItem = async (item: GmailDocumentationImportRecord) => { setBusy(item.id); try { await updateGmailDocumentationImport(item.id, { status:'ignored' }); await refreshImports(); } catch (err) { setError(err instanceof Error ? err.message : 'Unable to update this email.'); } finally { setBusy(null); } };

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

      {imports.some(item => item.status === 'pending') && <section className="space-y-3">
        <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2"><Inbox className="w-4 h-4" />Needs filing</h3>
        {imports.filter(item => item.status === 'pending').map(item => <GmailImportCard key={item.id} item={item} students={students.filter(s => s.status === 'active')} busy={busy === item.id} onFile={(sid, sub) => void fileItem(item, sid, sub)} onIgnore={() => void ignoreItem(item)} />)}
      </section>}
      {imports.some(item => item.status === 'filed') && <section className="space-y-2"><h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2"><FileCheck2 className="w-4 h-4" />Filed documentation</h3>
        {imports.filter(item => item.status === 'filed').slice(0,8).map(item => { const approved = approvedReports.some(r => r.classReportId === item.classReportId && r.status === 'approved'); return <div key={item.id} className="rounded-xl border border-emerald-200 dark:border-emerald-900 p-3"><p className="text-sm font-semibold">{item.subject}</p><p className="text-xs text-slate-500 mt-1">{item.matchedStudentName} · {item.subjectArea} · {item.date}</p><div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-xs text-emerald-700">Saved in Class Documentation</span><button type="button" onClick={() => void prepareDailyReportDraft(item)} disabled={busy !== null} className="rounded-lg bg-[#6D28D9] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy === 'draft-' + item.id ? 'Preparing…' : 'Prepare daily report draft'}</button>{approved && <button type="button" onClick={() => void emailApprovedReport(item)} disabled={busy !== null || emailedReportIds.includes(item.id)} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">{busy === 'email-' + item.id ? 'Sending…' : emailedReportIds.includes(item.id) ? 'Report emailed' : 'Email approved report'}</button>}</div></div>; })}
      </section>}

      {messages.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2"><h3 className="font-bold text-slate-900 dark:text-white">Retrieved email preview</h3><span className="text-xs text-slate-500">{messages.length} messages</span></div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/20 dark:border-blue-900 p-3 text-xs text-blue-800 dark:text-blue-200 flex items-start gap-2"><ShieldCheck className="w-4 h-4 shrink-0" />These raw email previews are also saved in your private teacher inbox. Use Needs filing above to attach them to a student record.</div>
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


interface GmailImportCardProps { item: GmailDocumentationImportRecord; students: Student[]; busy: boolean; onFile: (studentId: string, subjectArea: Subject) => void; onIgnore: () => void; }
function GmailImportCard({ item, students, busy, onFile, onIgnore }: GmailImportCardProps) {
  const suggestion = useMemo(() => suggestStudent(item, students), [item, students]);
  const [studentId, setStudentId] = useState(suggestion?.id || '');
  const [subjectArea, setSubjectArea] = useState<Subject | ''>(suggestSubject(item));
  useEffect(() => { if (!studentId && suggestion) setStudentId(suggestion.id); }, [studentId, suggestion]);
  return <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#14192B] p-4 space-y-3">
    <div><h4 className="font-semibold text-sm">{item.subject || 'No subject'}</h4><p className="text-xs text-slate-500 mt-1">{item.from} · {item.date}</p><p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words mt-2">{(item.body || item.snippet).slice(0,1000)}</p></div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Student<select value={studentId} onChange={e => setStudentId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"><option value="">Choose student</option>{students.map(st => <option key={st.id} value={st.id}>{st.fullName}</option>)}</select></label>
      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Subject<select value={subjectArea} onChange={e => setSubjectArea(e.target.value as Subject | '')} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"><option value="">Choose subject</option><option value={Subject.MATHEMATICS}>Mathematics</option><option value={Subject.TECHNOLOGY}>Technology</option></select></label>
    </div>
    <div className="flex flex-wrap justify-between items-center gap-2"><span className="text-xs text-slate-500">{suggestion ? 'Suggested: ' + suggestion.fullName : 'Student not confidently identified'}</span><div className="flex gap-2"><button type="button" onClick={onIgnore} disabled={busy} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold">Ignore</button><button type="button" onClick={() => onFile(studentId, subjectArea as Subject)} disabled={busy || !studentId || !subjectArea} className="inline-flex items-center gap-2 rounded-lg bg-[#6D28D9] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCheck2 className="w-3.5 h-3.5" />} File to student</button></div></div>
    <p className="text-xs text-slate-500 flex gap-2"><ShieldCheck className="w-3.5 h-3.5 shrink-0" />Original email is saved as source evidence. It does not imply the student understood the lesson.</p>
  </article>;
}
