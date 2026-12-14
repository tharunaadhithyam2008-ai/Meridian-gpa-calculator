import { Plus, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Course, CourseCalculation, ScaleType } from '../types/gpa';
import { GRADE_SCALES } from '../utils/gpaCalculator';

interface CourseTableProps {
  courses: Course[];
  results: CourseCalculation[];
  scale: ScaleType;
  hoveredCourseId: string | null;
  selectedCourseId: string | null;
  onAddCourse: () => void;
  onUpdateCourse: (id: string, patch: Partial<Course>) => void;
  onDeleteCourse: (id: string) => void;
  onHoverCourse: (id: string | null) => void;
  onSelectCourse: (id: string | null) => void;
}

export default function CourseTable({
  courses,
  results,
  scale,
  hoveredCourseId,
  selectedCourseId,
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onHoverCourse,
  onSelectCourse,
}: CourseTableProps) {
  const gradeOptions = GRADE_SCALES[scale];
  const resultById = new Map(results.map((r) => [r.id, r]));

  return (
    <section
      id="courses"
      aria-label="Course list and grades"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5 sm:p-6 surface-3d"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Semester Courses
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hover or click any row to inspect its 3D crystal pillar · Supports decimal credits (0.5 – 5.0+)
          </p>
        </div>

        <button
          type="button"
          onClick={onAddCourse}
          className="no-print btn-3d inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Course</span>
        </button>
      </div>

      {/* Empty State */}
      {courses.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
          <p className="font-display text-base font-semibold text-slate-800 dark:text-slate-200">
            No courses in this semester yet
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Add your first course to watch your GPA and 3D course monolith update in real time.
          </p>
          <button
            type="button"
            onClick={onAddCourse}
            className="btn-3d mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white min-h-[40px] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add First Course</span>
          </button>
        </div>
      ) : (
        <div className="mt-5">
          {/* Desktop Column Headers */}
          <div className="hidden md:grid md:grid-cols-[minmax(0,2.2fr)_120px_150px_96px_44px] gap-3 pb-2.5 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <div>Course Name / Code</div>
            <div>Credits</div>
            <div>Grade</div>
            <div className="text-right">Points</div>
            <div className="sr-only">Delete</div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            <AnimatePresence initial={false}>
              {courses.map((course, index) => {
                const calc = resultById.get(course.id);
                const isActive =
                  hoveredCourseId === course.id || selectedCourseId === course.id;
                const creditsError = calc?.creditsError ?? null;

                return (
                  <motion.div
                    key={course.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    onMouseEnter={() => onHoverCourse(course.id)}
                    onMouseLeave={() => onHoverCourse(null)}
                    onFocus={() => onSelectCourse(course.id)}
                    className={`py-3.5 md:py-3 transition-colors rounded-xl md:rounded-lg px-2.5 -mx-2.5 ${
                      isActive
                        ? 'bg-blue-50/80 dark:bg-blue-950/35 ring-1 ring-blue-300/70 dark:ring-blue-700/60'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2.2fr)_120px_150px_96px_44px] gap-3 items-start md:items-center">
                      {/* Course Name / Code */}
                      <div>
                        <label
                          htmlFor={`course-name-${course.id}`}
                          className="md:hidden block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
                        >
                          Course {index + 1} Name / Code
                        </label>
                        <input
                          id={`course-name-${course.id}`}
                          type="text"
                          value={course.name}
                          placeholder="e.g. CS101 - Intro to Programming"
                          onChange={(e) =>
                            onUpdateCourse(course.id, { name: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 min-h-[42px]"
                        />
                      </div>

                      {/* Credit Hours + Inline Validation */}
                      <div>
                        <label
                          htmlFor={`course-credits-${course.id}`}
                          className="md:hidden block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
                        >
                          Credit Hours
                        </label>
                        <input
                          id={`course-credits-${course.id}`}
                          type="number"
                          step="0.5"
                          min="0"
                          max="20"
                          value={course.credits}
                          placeholder="3.0"
                          aria-invalid={Boolean(creditsError)}
                          onChange={(e) =>
                            onUpdateCourse(course.id, { credits: e.target.value })
                          }
                          className={`w-full rounded-lg border px-3 py-2 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 min-h-[42px] ${
                            creditsError
                              ? 'border-red-500 focus:ring-red-500/30'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/30'
                          }`}
                        />
                        {creditsError && (
                          <p
                            role="alert"
                            className="mt-1 text-xs font-medium text-red-600 dark:text-red-400"
                          >
                            {creditsError}
                          </p>
                        )}
                      </div>

                      {/* Grade Letter Selector */}
                      <div>
                        <label
                          htmlFor={`course-grade-${course.id}`}
                          className="md:hidden block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
                        >
                          Grade Letter
                        </label>
                        <select
                          id={`course-grade-${course.id}`}
                          value={course.grade}
                          onChange={(e) =>
                            onUpdateCourse(course.id, { grade: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 min-h-[42px] cursor-pointer"
                        >
                          {gradeOptions.map((opt) => (
                            <option key={opt.letter} value={opt.letter}>
                              {opt.letter} ({opt.points.toFixed(scale === '4.0' ? 1 : 0)})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Mobile Points + Delete row */}
                      <div className="flex items-center justify-between md:contents pt-1 md:pt-0">
                        <div className="md:text-right">
                          <span className="md:hidden text-xs text-slate-500 dark:text-slate-400 mr-2">
                            Grade Points:
                          </span>
                          <span className="font-mono-tabular text-sm font-semibold text-slate-800 dark:text-slate-200">
                            {calc ? calc.qualityPoints.toFixed(2) : '0.00'}
                          </span>
                        </div>

                        <div className="no-print flex justify-end">
                          <button
                            type="button"
                            onClick={() => onDeleteCourse(course.id)}
                            aria-label={`Delete ${course.name || 'course'}`}
                            title="Delete course"
                            className="inline-flex items-center justify-center rounded-lg border border-transparent p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors min-w-[44px] min-h-[44px] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}
    </section>
  );
}
