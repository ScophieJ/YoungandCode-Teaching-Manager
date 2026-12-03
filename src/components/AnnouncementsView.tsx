import { useState } from 'react';
import {
  CheckCircle2,
  Megaphone,
  Send,
  Trash2,
} from 'lucide-react';
import {
  PlatformRole,
  type AnnouncementAudience,
  type AnnouncementCategory,
  type PlatformAnnouncement,
  type PlatformUser,
  type Student,
} from '../types/teaching';
import { createAnnouncement, deleteAnnouncement } from '../lib/platformService';
import { CARD_CLASS, INPUT_CLASS } from '../lib/uiTokens';

interface AnnouncementsViewProps {
  platformUser: PlatformUser;
  students: Student[];
  staffUsers: PlatformUser[];
  announcements: PlatformAnnouncement[];
}

export function AnnouncementsView({
  platformUser,
  students,
  staffUsers,
  announcements,
}: AnnouncementsViewProps) {
  const isOwner = platformUser.role === PlatformRole.OWNER;

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('general');
  const [audience, setAudience] = useState<AnnouncementAudience>('learners');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    students[0]?.id ?? ''
  );
  const [publishing, setPublishing] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const targetStudent =
      audience === 'student'
        ? students.find((s) => s.id === selectedStudentId)
        : undefined;

    if (audience === 'student' && !targetStudent) {
      setErrorMsg('Select a student for a student-specific announcement.');
      return;
    }

    setPublishing(true);
    try {
      await createAnnouncement({
        author: platformUser,
        title,
        body,
        category,
        audience,
        student: targetStudent,
        allStudents: students,
        staffUids: staffUsers
          .filter((u) => u.role === PlatformRole.TEACHER || u.role === PlatformRole.OWNER)
          .map((u) => u.uid),
      });
      setTitle('');
      setBody('');
      setSuccessMsg('Announcement published to recipients.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to publish announcement.'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await deleteAnnouncement(id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete announcement.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Announcements
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
          Publish schedule notices, homework reminders, and platform updates to learners,
          parents, and staff.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handlePublish}
          className={`lg:col-span-5 ${CARD_CLASS} p-6 space-y-4 self-start`}
        >
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Publish Announcement
            </h2>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Term 2 Mathematics Workshop Schedule"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className={INPUT_CLASS}
              >
                <option value="general">General</option>
                <option value="schedule">Schedule</option>
                <option value="homework">Homework</option>
                <option value="achievement">Achievement</option>
                <option value="system">System</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Audience
              </label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                className={INPUT_CLASS}
              >
                <option value="learners">My Linked Learners</option>
                <option value="student">Specific Student</option>
                {isOwner && <option value="all">Platform-Wide (Everyone)</option>}
                {isOwner && <option value="teachers">Teachers Only</option>}
              </select>
            </div>
          </div>

          {audience === 'student' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Target Student *
              </label>
              <select
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className={INPUT_CLASS}
              >
                {students.length === 0 ? (
                  <option value="">No students available</option>
                ) : (
                  students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Message *
            </label>
            <textarea
              rows={4}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your announcement clearly for students and parents..."
              className={INPUT_CLASS}
            />
          </div>

          <button
            type="submit"
            disabled={publishing}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl disabled:opacity-60 transition-all"
          >
            <Send className="w-4 h-4" />
            {publishing ? 'Publishing...' : 'Publish Announcement'}
          </button>
        </form>

        <div className={`lg:col-span-7 ${CARD_CLASS} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Published Announcements
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {announcements.length} total
            </span>
          </div>

          {announcements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No announcements published yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {announcements.map((ann) => {
                const canDelete = isOwner || ann.teacherId === platformUser.uid;
                return (
                  <div key={ann.id} className="p-5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            {ann.title}
                          </h3>
                          <span className="px-2 py-0.5 text-[11px] font-medium capitalize rounded-md bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                            {ann.category}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-medium rounded-md bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                            {ann.audience === 'all'
                              ? 'Everyone'
                              : ann.audience === 'teachers'
                              ? 'Teachers'
                              : ann.audience === 'student'
                              ? `Student: ${ann.studentName || 'Targeted'}`
                              : 'Linked Learners'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          By {ann.authorName} ·{' '}
                          <span className="font-mono">
                            {ann.publishedAtIso.slice(0, 10)}
                          </span>
                        </p>
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(ann.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors shrink-0"
                          aria-label={`Delete announcement ${ann.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                      {ann.body}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
