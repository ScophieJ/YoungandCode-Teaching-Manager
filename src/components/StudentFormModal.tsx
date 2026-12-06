import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Sparkles, UserPlus, X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  CurriculumFrameworkId,
  StudentStatus,
  Subject,
  type CatalogCourse,
  type CurriculumTemplate,
  type PlatformSettings,
  type Student,
  type StudentEnrollment,
} from '../types/teaching';
import {
  ACADEMIC_GRADES,
  CURRICULUM_FRAMEWORKS,
  TECH_SKILL_LEVELS,
  getCourseDurationConfig,
  inferNormalizedGrade,
} from '../lib/courseCatalogueData';
import { addMonthsIso, weeksForDurationMonths } from '../lib/curriculumGenerator';
import {
  enrollStudentInCourse,
  findMatchingCurriculumTemplate,
  flagStudentEnrollmentsForGradeChange,
} from '../lib/curriculumService';
import { createStudent, todayIsoDate, updateStudent } from '../lib/firestoreService';
import {
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
} from '../lib/uiTokens';

interface StudentFormModalProps {
  open: boolean;
  teacherId: string;
  student: Student | null;
  platformSettings?: PlatformSettings;
  studentEnrollments?: StudentEnrollment[];
  courses?: CatalogCourse[];
  templates?: CurriculumTemplate[];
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
  initialCourseId: string;
  initialGradeOrLevel: string;
  initialDurationMonths: number;
  initialStartDateIso: string;
  initialSessionsPerWeek: number;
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
  initialCourseId: '',
  initialGradeOrLevel: 'Beginner',
  initialDurationMonths: 3,
  initialStartDateIso: todayIsoDate(),
  initialSessionsPerWeek: 2,
};

export function StudentFormModal({
  open,
  teacherId,
  student,
  platformSettings,
  studentEnrollments = [],
  courses = [],
  templates = [],
  onClose,
}: StudentFormModalProps) {
  const [form, setForm] = useState<StudentFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.isActive),
    [courses]
  );

  useEffect(() => {
    if (!open) return;
    if (student) {
      setForm({
        ...EMPTY_FORM,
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
      setForm({
        ...EMPTY_FORM,
        initialStartDateIso: todayIsoDate(),
      });
    }
    setFormError(null);
  }, [open, student]);

  const selectedInitialCourse = useMemo(
    () => activeCourses.find((c) => c.id === form.initialCourseId) ?? null,
    [activeCourses, form.initialCourseId]
  );

  const initialCourseConfig = useMemo(
    () => getCourseDurationConfig(selectedInitialCourse ?? undefined),
    [selectedInitialCourse]
  );

  const initialTemplatePreview = useMemo(() => {
    if (!selectedInitialCourse) return null;
    const fw =
      form.curriculumFrameworkId ||
      platformSettings?.defaultCurriculumFrameworkId ||
      CurriculumFrameworkId.NG_NERDC;
    return findMatchingCurriculumTemplate(
      templates,
      selectedInitialCourse.id,
      form.initialGradeOrLevel || (selectedInitialCourse.division === 'technology' ? 'Beginner' : 'Primary 5'),
      fw as CurriculumFrameworkId
    );
  }, [selectedInitialCourse, templates, form.curriculumFrameworkId, form.initialGradeOrLevel, platformSettings]);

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
        const createdStudentId = await createStudent(teacherId, {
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

        if (selectedInitialCourse) {
          const fw =
            resolvedFramework ??
            platformSettings?.defaultCurriculumFrameworkId ??
            CurriculumFrameworkId.NG_NERDC;
          const level =
            form.initialGradeOrLevel ||
            (selectedInitialCourse.division === 'technology'
              ? selectedInitialCourse.applicableLevels[0] || 'Beginner'
              : resolvedEducationLevel || selectedInitialCourse.applicableLevels[0] || 'Primary 5');
          const syntheticStudent: Student = {
            id: createdStudentId,
            teacherId,
            fullName: form.fullName.trim(),
            subjects: form.subjects,
            age: form.age.trim(),
            grade: form.grade.trim(),
            educationLevel: resolvedEducationLevel,
            curriculumFrameworkId: fw,
            school: form.school.trim(),
            guardianName: form.guardianName.trim(),
            teachingNotes: form.teachingNotes.trim(),
            status: StudentStatus.ACTIVE,
          };
          await enrollStudentInCourse({
            staffUid: teacherId,
            student: syntheticStudent,
            course: selectedInitialCourse,
            gradeOrLevel: level,
            frameworkId: fw,
            templates,
            existingEnrollments: [],
            durationMonths: form.initialDurationMonths,
            startDateIso: form.initialStartDateIso,
            sessionsPerWeek: form.initialSessionsPerWeek,
            hoursPerWeek: initialCourseConfig.expectedHoursPerWeek,
          });
        }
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
      className={MODAL_BACKDROP_CLASS}
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-modal-title"
    >
      <div className={`${MODAL_PANEL_CLASS} max-w-lg p-4 sm:p-6`}>
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <h2
              id="student-modal-title"
              className="text-lg font-semibold text-[#172033] dark:text-white truncate"
            >
              {student ? `Edit ${student.fullName}` : 'Add New Student'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 shrink-0`}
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

          {!student && activeCourses.length > 0 && (
            <div className={`${LAVENDER_PANEL_CLASS} p-3.5 sm:p-4 space-y-3`}>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4C1D95] dark:text-[#DDD6FE]">
                <Sparkles className="w-3.5 h-3.5 text-[#6D28D9]" />
                Initial Course &amp; Auto-Generated Curriculum (Optional)
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Enrol Immediately in Course
                </label>
                <select
                  value={form.initialCourseId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    const courseObj = activeCourses.find((c) => c.id === cid);
                    const cfg = getCourseDurationConfig(courseObj);
                    setForm((prev) => ({
                      ...prev,
                      initialCourseId: cid,
                      initialDurationMonths: cfg.defaultDurationMonths,
                      initialSessionsPerWeek: cfg.recommendedSessionsPerWeek,
                      initialGradeOrLevel:
                        courseObj?.division === 'technology'
                          ? courseObj.applicableLevels[0] || 'Beginner'
                          : prev.educationLevel || inferNormalizedGrade(prev.grade) || courseObj?.applicableLevels[0] || 'Primary 5',
                      subjects: courseObj
                        ? Array.from(new Set([...prev.subjects, courseObj.legacySubject]))
                        : prev.subjects,
                    }));
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="">Assign later in Student Profile</option>
                  {activeCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.division === 'technology' ? 'Technology' : 'Academic'})
                    </option>
                  ))}
                </select>
              </div>

              {selectedInitialCourse && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Level / Grade
                    </label>
                    <select
                      value={form.initialGradeOrLevel}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, initialGradeOrLevel: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    >
                      {(selectedInitialCourse.division === 'technology'
                        ? TECH_SKILL_LEVELS
                        : ACADEMIC_GRADES
                      )
                        .filter((lvl) => selectedInitialCourse.applicableLevels.includes(lvl))
                        .map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Learning Duration
                    </label>
                    <select
                      value={form.initialDurationMonths}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          initialDurationMonths: Number(e.target.value),
                        }))
                      }
                      className={INPUT_CLASS}
                    >
                      {initialCourseConfig.availableDurationMonths.map((m) => (
                        <option key={m} value={m}>
                          {m} Months ({weeksForDurationMonths(m)} weeks)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={form.initialStartDateIso}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, initialStartDateIso: e.target.value }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Sessions / Week
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={7}
                      value={form.initialSessionsPerWeek}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          initialSessionsPerWeek: Math.max(1, Math.min(7, Number(e.target.value) || 2)),
                        }))
                      }
                      className={`${INPUT_CLASS} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="sm:col-span-2 text-[11px] text-[#4C1D95] dark:text-[#DDD6FE] flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Expected completion:{' '}
                      <strong className="font-mono">
                        {addMonthsIso(form.initialStartDateIso || todayIsoDate(), form.initialDurationMonths)}
                      </strong>
                      {initialTemplatePreview?.template
                        ? ` · Will auto-generate from "${initialTemplatePreview.template.courseTitle}" template.`
                        : ' · No matching template yet; staff can attach template later.'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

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

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
            >
              {saving ? 'Saving...' : student ? 'Save Changes' : 'Create Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
