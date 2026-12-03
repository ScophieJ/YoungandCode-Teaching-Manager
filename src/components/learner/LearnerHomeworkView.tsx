import { useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Send,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  formatHomeworkStatusLabel,
  getEffectiveHomeworkStatus,
  HomeworkLinkKind,
  Subject,
  type CanonicalHomeworkStatus,
  type Homework,
  type HomeworkLink,
} from '../../types/teaching';
import { todayIsoDate } from '../../lib/firestoreService';
import { submitLearnerHomework } from '../../lib/platformService';
import {
  CARD_CLASS,
  FILTER_INPUT_CLASS,
  getHomeworkStatusClass,
  getSubjectBadgeClass,
  INPUT_CLASS,
} from '../../lib/uiTokens';
import { HomeworkLinkBadges, HomeworkLinkListEditor } from '../HomeworkLinkListEditor';

interface LearnerHomeworkViewProps {
  homework: Homework[];
}

export function LearnerHomeworkView({ homework }: LearnerHomeworkViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | CanonicalHomeworkStatus>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | Subject>('all');
  const [submittingItem, setSubmittingItem] = useState<Homework | null>(null);
  const [workSummary, setWorkSummary] = useState('');
  const [submissionLinks, setSubmissionLinks] = useState<HomeworkLink[]>([]);
  const [draftLinkTitle, setDraftLinkTitle] = useState('');
  const [draftLinkUrl, setDraftLinkUrl] = useState('');
  const [draftLinkKind, setDraftLinkKind] = useState<HomeworkLinkKind>(HomeworkLinkKind.GOOGLE_DOC);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const today = todayIsoDate();

  const filtered = homework.filter((h) => {
    if (subjectFilter !== 'all' && h.subject !== subjectFilter) return false;
    if (statusFilter !== 'all' && getEffectiveHomeworkStatus(h, today) !== statusFilter) {
      return false;
    }
    return true;
  });

  const openSubmitModal = (hw: Homework) => {
    setSubmittingItem(hw);
    setWorkSummary(hw.studentWorkSummary ?? '');
    setSubmissionLinks(hw.submissionLinks ?? []);
    setDraftLinkTitle('');
    setDraftLinkUrl('');
    setDraftLinkKind(HomeworkLinkKind.GOOGLE_DOC);
    setFormError(null);
  };

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingItem) return;
    setFormError(null);
    setSaving(true);
    try {
      await submitLearnerHomework(submittingItem.id, {
        studentWorkSummary: workSummary,
        submissionLinks,
      });
      setSubmittingItem(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit homework.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Homework &amp; Submissions
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Track due dates, submit completed work links, and review instructor feedback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | CanonicalHomeworkStatus)
            }
            aria-label="Filter homework by status"
            className={`${FILTER_INPUT_CLASS} w-auto`}
          >
            <option value="all">All Statuses</option>
            <option value="assigned">Assigned</option>
            <option value="overdue">Overdue</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under Review</option>
            <option value="completed">Completed</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'all' | Subject)}
            aria-label="Filter homework by subject"
            className={`${FILTER_INPUT_CLASS} w-auto`}
          >
            <option value="all">All Subjects</option>
            <option value={Subject.MATHEMATICS}>Mathematics</option>
            <option value={Subject.TECHNOLOGY}>Technology</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={`${CARD_CLASS} p-10 text-center space-y-2`}>
          <CheckSquare className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No homework assignments match the selected filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((hw) => {
            const eff = getEffectiveHomeworkStatus(hw, today);
            const canSubmit =
              eff === 'assigned' || eff === 'overdue' || eff === 'submitted';

            return (
              <div key={hw.id} className={`${CARD_CLASS} p-5 sm:p-6 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        {hw.title}
                      </h2>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                          hw.subject
                        )}`}
                      >
                        {hw.subject}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getHomeworkStatusClass(
                          eff
                        )}`}
                      >
                        {formatHomeworkStatusLabel(eff)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span className="font-sans font-semibold text-slate-700 dark:text-slate-200">
                        {hw.studentName}
                      </span>
                      {' · '}Due {hw.dueDate}
                      {hw.submittedDate ? ` · Submitted ${hw.submittedDate}` : ''}
                    </p>
                  </div>

                  {canSubmit && (
                    <button
                      type="button"
                      onClick={() => openSubmitModal(hw)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 rounded-xl shadow-xs transition-all shrink-0 self-start"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {eff === 'submitted' ? 'Update Submission' : 'Submit Homework'}
                    </button>
                  )}
                </div>

                {(hw.instructions || hw.questionsOrTasks) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {hw.instructions && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                          Instructions
                        </p>
                        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                          {hw.instructions}
                        </p>
                      </div>
                    )}
                    {hw.questionsOrTasks && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                          Questions &amp; Tasks
                        </p>
                        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                          {hw.questionsOrTasks}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {hw.supportingLinks && hw.supportingLinks.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Supporting Links
                    </p>
                    <HomeworkLinkBadges links={hw.supportingLinks} />
                  </div>
                )}

                {(hw.studentWorkSummary || (hw.submissionLinks && hw.submissionLinks.length > 0)) && (
                  <div className="p-3.5 rounded-xl bg-violet-50/60 dark:bg-violet-500/10 border border-violet-200/70 dark:border-violet-500/20 space-y-2">
                    <p className="text-xs font-semibold text-violet-800 dark:text-violet-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Your Submitted Work
                    </p>
                    {hw.studentWorkSummary && (
                      <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                        {hw.studentWorkSummary}
                      </p>
                    )}
                    <HomeworkLinkBadges links={hw.submissionLinks} />
                  </div>
                )}

                {(hw.score || hw.feedback || hw.areasForImprovement) && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Teacher Assessment &amp; Feedback
                      </p>
                      {hw.score && (
                        <span className="text-xs font-mono font-bold text-emerald-800 dark:text-emerald-200">
                          Score: {hw.score}
                        </span>
                      )}
                    </div>
                    {hw.feedback && (
                      <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                        {hw.feedback}
                      </p>
                    )}
                    {hw.areasForImprovement && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
                        <span className="font-semibold">Next focus: </span>
                        {hw.areasForImprovement}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Homework Submission Modal */}
      {submittingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white dark:bg-[#131D33] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  Submit: {submittingItem.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {submittingItem.studentName} · Due {submittingItem.dueDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmittingItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitWork} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Work Summary or Answers
                </label>
                <textarea
                  rows={4}
                  maxLength={BLUEPRINT_LIMITS.homework.studentWorkSummaryMax}
                  value={workSummary}
                  onChange={(e) => setWorkSummary(e.target.value)}
                  placeholder="Write your notes, answers, or reflections on the assignment..."
                  className={INPUT_CLASS}
                />
              </div>

              <HomeworkLinkListEditor
                label="Submission Links (Google Docs, Miro, GitHub, Drive)"
                helperText="Attach links to completed documents, boards, or code projects."
                links={submissionLinks}
                onChange={setSubmissionLinks}
                draftTitle={draftLinkTitle}
                onDraftTitleChange={setDraftLinkTitle}
                draftUrl={draftLinkUrl}
                onDraftUrlChange={setDraftLinkUrl}
                draftKind={draftLinkKind}
                onDraftKindChange={setDraftLinkKind}
              />

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittingItem(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 rounded-xl disabled:opacity-60 transition-all"
                >
                  <Send className="w-4 h-4" />
                  {saving ? 'Submitting...' : 'Submit Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
