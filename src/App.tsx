import { useEffect, useMemo, useState } from 'react';
import { Download, Printer, RotateCcw } from 'lucide-react';
import ConfirmResetModal from './components/ConfirmResetModal';
import CourseTable from './components/CourseTable';
import FormulaGuide from './components/FormulaGuide';
import GpaStage3D from './components/GpaStage3D';
import SummaryCards from './components/SummaryCards';
import TargetEstimator from './components/TargetEstimator';
import TopBar from './components/TopBar';
import {
  Course,
  PersistedState,
  PreviousRecord,
  ScaleType,
  TargetInput,
} from './types/gpa';
import {
  SCALE_MAX,
  buildCsvReport,
  calculateGpaStats,
  createSampleCourses,
  getStandingInfo,
  mapGradeBetweenScales,
} from './utils/gpaCalculator';

const STORAGE_KEY = 'meridian_gpa_v1';

function getDefaultState(): PersistedState {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  return {
    scale: '4.0',
    courses: createSampleCourses('4.0'),
    previous: {
      enabled: false,
      credits: '30',
      gpa: '3.50',
    },
    target: {
      desiredCgpa: '3.75',
      upcomingCredits: '15',
    },
    theme: prefersDark ? 'dark' : 'light',
  };
}

function loadInitialState(): PersistedState {
  const fallback = getDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const scale: ScaleType = parsed.scale === '10.0' ? '10.0' : '4.0';
    const courses = Array.isArray(parsed.courses) ? parsed.courses : fallback.courses;
    const previous: PreviousRecord =
      parsed.previous && typeof parsed.previous === 'object'
        ? {
            enabled: Boolean(parsed.previous.enabled),
            credits: String(parsed.previous.credits ?? ''),
            gpa: String(parsed.previous.gpa ?? ''),
          }
        : fallback.previous;
    const target: TargetInput =
      parsed.target && typeof parsed.target === 'object'
        ? {
            desiredCgpa: String(parsed.target.desiredCgpa ?? ''),
            upcomingCredits: String(parsed.target.upcomingCredits ?? ''),
          }
        : fallback.target;
    const theme = parsed.theme === 'dark' ? 'dark' : 'light';

    return { scale, courses, previous, target, theme };
  } catch {
    return fallback;
  }
}

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [hoveredCourseId, setHoveredCourseId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  // Auto-save state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [state]);

  const stats = useMemo(
    () => calculateGpaStats(state.courses, state.scale, state.previous),
    [state.courses, state.scale, state.previous]
  );

  const standing = useMemo(
    () => getStandingInfo(stats.semesterGpa, stats.hasValidCourses, state.scale),
    [stats.semesterGpa, stats.hasValidCourses, state.scale]
  );

  const parsedTargetCgpa = useMemo(() => {
    const num = Number(state.target.desiredCgpa.trim());
    if (
      state.target.desiredCgpa.trim() === '' ||
      !Number.isFinite(num) ||
      num < 0 ||
      num > SCALE_MAX[state.scale]
    ) {
      return null;
    }
    return num;
  }, [state.target.desiredCgpa, state.scale]);

  const handleToggleTheme = () => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const handleSwitchScale = (nextScale: ScaleType) => {
    if (nextScale === state.scale) return;

    setState((prev) => {
      const ratioFactor = SCALE_MAX[nextScale] / SCALE_MAX[prev.scale];

      const convertedCourses = prev.courses.map((c) => ({
        ...c,
        grade: mapGradeBetweenScales(c.grade, prev.scale, nextScale),
      }));

      const prevGpaNum = Number(prev.previous.gpa);
      const convertedPrevGpa =
        prev.previous.gpa.trim() !== '' && Number.isFinite(prevGpaNum)
          ? Math.min(SCALE_MAX[nextScale], prevGpaNum * ratioFactor).toFixed(2)
          : prev.previous.gpa;

      const targetNum = Number(prev.target.desiredCgpa);
      const convertedTarget =
        prev.target.desiredCgpa.trim() !== '' && Number.isFinite(targetNum)
          ? Math.min(SCALE_MAX[nextScale], targetNum * ratioFactor).toFixed(2)
          : prev.target.desiredCgpa;

      return {
        ...prev,
        scale: nextScale,
        courses: convertedCourses,
        previous: { ...prev.previous, gpa: convertedPrevGpa },
        target: { ...prev.target, desiredCgpa: convertedTarget },
      };
    });
  };

  const handleAddCourse = () => {
    const newId = `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaultGrade = state.scale === '10.0' ? 'A' : 'B+';
    const newCourse: Course = {
      id: newId,
      name: '',
      credits: '3.0',
      grade: defaultGrade,
    };
    setState((prev) => ({
      ...prev,
      courses: [...prev.courses, newCourse],
    }));
    setSelectedCourseId(newId);
  };

  const handleUpdateCourse = (id: string, patch: Partial<Course>) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleDeleteCourse = (id: string) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== id),
    }));
    if (hoveredCourseId === id) setHoveredCourseId(null);
    if (selectedCourseId === id) setSelectedCourseId(null);
  };

  const handleDownloadCsv = () => {
    const csv = buildCsvReport(stats, state.scale, state.previous);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `gpa-summary-${state.scale}-scale.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintSummary = () => {
    window.print();
  };

  const handleRestoreSamples = () => {
    setState((prev) => ({
      ...prev,
      courses: createSampleCourses(prev.scale),
      previous: {
        enabled: false,
        credits: '30',
        gpa: prev.scale === '4.0' ? '3.50' : '8.50',
      },
      target: {
        desiredCgpa: prev.scale === '4.0' ? '3.75' : '8.80',
        upcomingCredits: '15',
      },
    }));
    setSelectedCourseId(null);
    setHoveredCourseId(null);
    setResetModalOpen(false);
  };

  const handleClearAll = () => {
    setState((prev) => ({
      ...prev,
      courses: [],
      previous: {
        enabled: false,
        credits: '',
        gpa: '',
      },
      target: {
        desiredCgpa: '',
        upcomingCredits: '',
      },
    }));
    setSelectedCourseId(null);
    setHoveredCourseId(null);
    setResetModalOpen(false);
  };

  return (
    <div id="top" className="min-h-screen flex flex-col">
      <TopBar theme={state.theme} onToggleTheme={handleToggleTheme} />

      <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Print-Only Summary Banner */}
        <div className="hidden print-only border-b border-slate-300 pb-4 mb-4">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Meridian GPA — Academic Summary Report
          </h1>
          <p className="text-sm text-slate-600">
            Grading Scale: {state.scale} Scale · Generated {new Date().toLocaleDateString()}
          </p>
        </div>

        {/* Page Intro & Workspace Action Toolbar */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              Semester &amp; Cumulative GPA Studio
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Model your semester grades in real time, inspect weighted course columns in 3D, and
              plan your target cumulative GPA.
            </p>
          </div>

          {/* Workspace Toolbar: Grading Scale Switch + Export + Print + Reset */}
          <div className="no-print flex flex-wrap items-center gap-2.5">
            {/* Segmented Grading Scale Control */}
            <div
              role="group"
              aria-label="Grading scale"
              className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] p-1"
            >
              {(['4.0', '10.0'] as const).map((sc) => {
                const active = state.scale === sc;
                return (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => handleSwitchScale(sc)}
                    aria-pressed={active}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[34px] cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sc === '4.0' ? '4.0 Scale' : '10-Point Scale'}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[42px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download CSV</span>
            </button>

            <button
              type="button"
              onClick={handlePrintSummary}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors min-h-[42px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Summary</span>
            </button>

            <button
              type="button"
              onClick={() => setResetModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/70 bg-white dark:bg-[#131C31] px-3.5 py-2 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors min-h-[42px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </section>

        {/* Primary Focal Row: Interactive 3D Stage + Live GPA Summary */}
        <section
          id="stage-3d"
          className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] gap-6 items-start"
        >
          <div className="no-print">
            <GpaStage3D
              courses={stats.courseResults}
              semesterGpa={stats.semesterGpa}
              cumulativeGpa={stats.cumulativeGpa}
              scale={state.scale}
              targetCgpa={parsedTargetCgpa}
              theme={state.theme}
              hoveredCourseId={hoveredCourseId}
              selectedCourseId={selectedCourseId}
              onHoverCourse={setHoveredCourseId}
              onSelectCourse={setSelectedCourseId}
              standingTone={standing.tone}
            />
          </div>

          <SummaryCards
            stats={stats}
            scale={state.scale}
            previous={state.previous}
            onUpdatePrevious={(previous) =>
              setState((prev) => ({ ...prev, previous }))
            }
          />
        </section>

        {/* Workspace Grid: Dynamic Course Table + Target GPA Estimator */}
        <section className="grid grid-cols-1 xl:grid-cols-[1.4fr_0.9fr] gap-6 items-start">
          <CourseTable
            courses={state.courses}
            results={stats.courseResults}
            scale={state.scale}
            hoveredCourseId={hoveredCourseId}
            selectedCourseId={selectedCourseId}
            onAddCourse={handleAddCourse}
            onUpdateCourse={handleUpdateCourse}
            onDeleteCourse={handleDeleteCourse}
            onHoverCourse={setHoveredCourseId}
            onSelectCourse={setSelectedCourseId}
          />

          <TargetEstimator
            stats={stats}
            scale={state.scale}
            target={state.target}
            onUpdateTarget={(target) =>
              setState((prev) => ({ ...prev, target }))
            }
          />
        </section>

        {/* Formula & Active Scale Reference */}
        <FormulaGuide scale={state.scale} />
      </main>

      <footer className="no-print border-t border-slate-200 dark:border-slate-800 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
        Meridian GPA · Auto-saved locally in your browser · Supports 4.0 and 10-point scales
      </footer>

      <ConfirmResetModal
        open={resetModalOpen}
        onCancel={() => setResetModalOpen(false)}
        onRestoreSamples={handleRestoreSamples}
        onClearAll={handleClearAll}
      />
    </div>
  );
}
