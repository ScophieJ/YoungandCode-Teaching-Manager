import { useEffect, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CurriculumFrameworkId,
  Subject,
  type PlatformSettings,
  type Student,
  type StudentEnrollment,
} from '../types/teaching';
import { ACADEMIC_GRADES, CURRICULUM_FRAMEWORKS, inferNormalizedGrade } from '../lib/courseCatalogueData';
import { flagStudentEnrollmentsForGradeChange } from '../lib/curriculumService';
import { createStudent, updateStudent } from '../lib/firestoreService';
import { INPUT_CLASS, PRIMARY_BTN_CLASS, SECONDARY_BTN_CLASS } from '../lib/uiTokens';

interface StudentFormModalProps {
  open: boolean;
  teacherId: string;
  student: Student | null;
  platformSettings?: PlatformSettings;
  studentEnrollments?: StudentEnrollment[];
  onClose: () => void;
}

interface StudentFormState {
  fullName: string;
  age: string;
  grade: string;
  educationLevel: string;
  curriculumFrameworkId: CurriculumFrameworkId | '';
  school: string;
  subjects: Subject[];
  guardianName: string;
  teachingNotes: string;
}

const EMPTY_FORM: StudentFormState = {
  fullName: '',
  age: '',
  grade: '',
  educationLevel: '',
  curriculumFrameworkId: '',
  school: '',
  subjects: [Subject.TECHNOLOGY],
  guardianName: '',
  teachingNotes: '',
};

export function StudentFormModal({
  open,
  teacherId,
  student,
  platformSettings,
  studentEnrollments = [],
  onClose,
}: StudentFormModalProps) {
  const [form, setForm] = useState<StudentFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (student) {
      setForm({
        fullName: student.fullName,
        age: student.age ?? '',
        grade: student.grade ?? '',
        educationLevel: student.educationLevel ?? inferNormalizedGrade(student.grade),
        curriculumFrameworkId: student.curriculumFrameworkId ?? '',
        school: student.school ?? '',
        subjects: [...student.subjects],
        guardianName: student.guardianName ?? '',
        teachingNotes: student.teachingNotes ?? '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setFormError(null);
  }, [open, student]);

  if (!open) return null;

  const toggleSubject = (subject: Subject) => {
    setForm((prev) => {
      const exists = prev.subjects.includes(subject);
      const next = exists
        ? prev.subjects.filter((s) => s !== subject)
        : [...prev.subjects, subject];
      return { ...prev, subjects: next };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.fullName.trim()) {
      setFormError('Please enter the student full name.');
      return;
    }
    if (form.age.trim()) {
      const ageNum = Number(form.age.trim());
      if (Number.isNaN(ageNum) || ageNum < 1 || ageNum > 99) {
        setFormError('Age must be a valid number between 1 and 99.');
        return;
      }
    }
    if (form.subjects.length === 0) {
      setFormError('Select at least one subject (Mathematics or Technology).');
      return;
    }

    const resolvedEducationLevel =
      form.educationLevel.trim() || inferNormalizedGrade(form.grade) || '';
    const resolvedFramework = form.curriculumFrameworkId || undefined;

    setSaving(true);
    try {
      if (student) {
        const previousGradeOrLevel =
          student.educationLevel || inferNormalizedGrade(student.grade) || student.grade || '';
        const gradeChanged =
          (student.grade ?? '').trim() !== form.grade.trim() ||
          (student.educationLevel ?? '').trim() !== resolvedEducationLevel ||
          (student.curriculumFrameworkId ?? '') !== (form.curriculumFrameworkId ?? '');

        await updateStudent(student.id, {
          fullName: form.fullName,
          age: form.age,
          grade: form.grade,
          educationLevel: resolvedEducationLevel,
          ...(resolvedFramework ? { curriculumFrameworkId: resolvedFramework } : {}),
          school: form.school,
          subjects: form.subjects,
          guardianName: form.guardianName,
          teachingNotes: form.teachingNotes,
        });

        if (gradeChanged && studentEnrollments.length > 0) {
          await flagStudentEnrollmentsForGradeChange({
            studentId: student.id,
            previousGradeOrLevel,
            enrollments: studentEnrollments,
          });
        }
      } else {
        await createStudent(teacherId, {
          fullName: form.fullName,
          age: form.age,
          grade: form.grade,
          educationLevel: resolvedEducationLevel,
          ...(resolvedFramework ? { curriculumFrameworkId: resolvedFramework } : {}),
          school: form.school,
          subjects: form.subjects,
          guardianName: form.guardianName,
          teachingNotes: form.teachingNotes,
        });
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save student.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#14192B] border border-[#6D28D9]/15 dark:border-white/10 rounded-2xl p-6 shadow-xl my-8">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <h2
              id="student-modal-title"
              className="text-lg font-semibold text-[#172033] dark:text-white"
            >
              {student ? `Edit ${student.fullName}` : 'Add New Student'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="student-full-name"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Full Name *
            </label>
            <input
              id="student-full-name"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.student.fullNameMax}
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="e.g., Tahir Salawu"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="student-age"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Age
              </label>
              <input
                id="student-age"
                type="number"
                min={1}
                max={99}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
                placeholder="e.g., 10"
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label
                htmlFor="student-grade"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Grade / Class Label
              </label>
              <input
                id="student-grade"
                type="text"
                maxLength={BLUEPRINT_LIMITS.student.gradeMax}
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value })}
                placeholder="e.g., Primary 5 or Grade 5"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="student-education-level"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Standardized Grade Stage (for Curriculum)
              </label>
              <select
                id="student-education-level"
                value={form.educationLevel}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    educationLevel: val,
                    grade: prev.grade.trim() ? prev.grade : val,
                  }));
                }}
                className={INPUT_CLASS}
              >
                <option value="">Auto-detect from Grade ({inferNormalizedGrade(form.grade) || 'None'})</option>
                {ACADEMIC_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="student-framework"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Curriculum Framework
              </label>
              <select
                id="student-framework"
                value={form.curriculumFrameworkId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    curriculumFrameworkId: e.target.value as CurriculumFrameworkId | '',
                  })
                }
                className={INPUT_CLASS}
              >
                <option value="">
                  Use Platform Default (
                  {
                    CURRICULUM_FRAMEWORKS[
                      platformSettings?.defaultCurriculumFrameworkId ??
                        CurriculumFrameworkId.NG_NERDC
                    ]?.shortLabel
                  }
                  )
                </option>
                {Object.values(CURRICULUM_FRAMEWORKS).map((fw) => (
                  <option key={fw.id} value={fw.id}>
                    {fw.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="student-school"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                School
              </label>
              <input
                id="student-school"
                type="text"
                maxLength={BLUEPRINT_LIMITS.student.schoolMax}
                value={form.school}
                onChange={(e) => setForm({ ...form, school: e.target.value })}
                placeholder="School name"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="student-guardian"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Parent / Guardian Name(s)
              </label>
              <input
                id="student-guardian"
                type="text"
                maxLength={BLUEPRINT_LIMITS.student.guardianNameMax}
                value={form.guardianName}
                onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                placeholder="Parent or guardian name"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
              Subjects *
            </span>
            <div className="flex flex-wrap gap-3">
              {[Subject.MATHEMATICS, Subject.TECHNOLOGY].map((subj) => {
                const checked = form.subjects.includes(subj);
                const isMath = subj === Subject.MATHEMATICS;
                return (
                  <label
                    key={subj}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? isMath
                          ? 'bg-[#F3E8FF] dark:bg-[#6D28D9]/20 border-[#6D28D9]/35 text-[#4C1D95] dark:text-[#DDD6FE]'
                          : 'bg-[#FFF7ED] dark:bg-[#F97316]/18 border-[#F97316]/35 text-[#C2410C] dark:text-[#FDBA74]'
                        : 'bg-white dark:bg-[#0F1526] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-[#F8F7FC] dark:hover:bg-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSubject(subj)}
                      className="accent-[#6D28D9]"
                    />
                    {subj}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="student-notes"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Additional Teaching Notes
            </label>
            <textarea
              id="student-notes"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.student.teachingNotesMax}
              value={form.teachingNotes}
              onChange={(e) => setForm({ ...form, teachingNotes: e.target.value })}
              placeholder="Learning preferences, pace, or helpful context..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className={SECONDARY_BTN_CLASS}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={PRIMARY_BTN_CLASS}
            >
              {saving ? 'Saving...' : student ? 'Save Changes' : 'Create Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
