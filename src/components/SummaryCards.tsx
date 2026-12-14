import { useState, type MouseEvent } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  MinusCircle,
} from 'lucide-react';
import { GpaStats, PreviousRecord, ScaleType, StandingTone } from '../types/gpa';
import { SCALE_MAX, getStandingInfo } from '../utils/gpaCalculator';

interface SummaryCardsProps {
  stats: GpaStats;
  scale: ScaleType;
  previous: PreviousRecord;
  onUpdatePrevious: (next: PreviousRecord) => void;
}

function getStandingStyles(tone: StandingTone) {
  switch (tone) {
    case 'distinction':
      return {
        box: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300',
        stroke: '#10b981',
        bar: 'bg-emerald-600 dark:bg-emerald-500',
        Icon: Award,
      };
    case 'good':
      return {
        box: 'bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300',
        stroke: '#2563eb',
        bar: 'bg-blue-600 dark:bg-blue-500',
        Icon: CheckCircle2,
      };
    case 'satisfactory':
      return {
        box: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300',
        stroke: '#d97706',
        bar: 'bg-amber-600 dark:bg-amber-500',
        Icon: Info,
      };
    case 'warning':
      return {
        box: 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300',
        stroke: '#dc2626',
        bar: 'bg-red-600 dark:bg-red-500',
        Icon: AlertTriangle,
      };
    default:
      return {
        box: 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
        stroke: '#64748b',
        bar: 'bg-slate-400 dark:bg-slate-600',
        Icon: MinusCircle,
      };
  }
}

function getCourseSegmentColor(ratio: number): string {
  if (ratio >= 0.875) return 'bg-emerald-500';
  if (ratio >= 0.725) return 'bg-blue-600';
  if (ratio >= 0.5) return 'bg-amber-500';
  return 'bg-red-500';
}

export default function SummaryCards({
  stats,
  scale,
  previous,
  onUpdatePrevious,
}: SummaryCardsProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const maxScale = SCALE_MAX[scale];
  const semStanding = getStandingInfo(stats.semesterGpa, stats.hasValidCourses, scale);
  const semStyles = getStandingStyles(semStanding.tone);
  const SemIcon = semStyles.Icon;

  const cgpaStanding = getStandingInfo(
    stats.cumulativeGpa,
    stats.cumulativeCredits > 0,
    scale
  );
  const cgpaStyles = getStandingStyles(cgpaStanding.tone);
  const CgpaIcon = cgpaStyles.Icon;

  const progressRatio = Math.min(1, Math.max(0, stats.semesterGpa / maxScale));
  const progressPct = progressRatio * 100;

  // SVG 240-degree precision arc gauge geometry
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 0.72;
  const arcLength = circumference * arcFraction;
  const dashOffset = arcLength * (1 - progressRatio);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 6).toFixed(2)),
      ry: Number((px * 6).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  const validCourses = stats.courseResults.filter((c) => c.creditsValid);

  return (
    <div className="space-y-4">
      {/* 3D Tilt Hero Semester GPA Card */}
      <div className="perspective-stage">
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={resetTilt}
          style={{
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
          className="card-3d-tilt rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 surface-3d"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Semester GPA ({scale} Scale)
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-display font-mono-tabular text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {stats.semesterGpa.toFixed(2)}
                </span>
                <span className="font-mono-tabular text-sm text-slate-500 dark:text-slate-400">
                  / {maxScale.toFixed(1)}
                </span>
              </div>

              {/* Dual-Coded Standing Indicator */}
              <div
                className={`mt-3 inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold ${semStyles.box}`}
              >
                <SemIcon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">{semStanding.label}</span>
              </div>
            </div>

            {/* Radial Precision Arc Gauge */}
            <div className="relative h-24 w-24 shrink-0" aria-hidden="true">
              <svg viewBox="0 0 100 100" className="h-full w-full">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${arcLength} ${circumference}`}
                  transform="rotate(140 50 50)"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={semStyles.stroke}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={`${arcLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform="rotate(140 50 50)"
                  style={{ transition: 'stroke-dashoffset 320ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
                <span className="font-mono-tabular text-sm font-bold text-slate-900 dark:text-slate-100">
                  {Math.round(progressPct)}%
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  of max
                </span>
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
            {semStanding.detail}
          </p>

          {/* Proportional Course Credit Distribution Strip */}
          {validCourses.length > 0 && stats.totalCredits > 0 && (
            <div className="mt-4">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                <span>Credit Weight Breakdown</span>
                <span className="font-mono-tabular">
                  {validCourses.length} {validCourses.length === 1 ? 'Course' : 'Courses'}
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 gap-0.5">
                {validCourses.map((c) => {
                  const share = (c.credits / stats.totalCredits) * 100;
                  const ratio = c.gradePoint / maxScale;
                  return (
                    <div
                      key={c.id}
                      title={`${c.name || 'Course'}: ${c.credits.toFixed(1)} cr (${c.gradeLetter})`}
                      style={{ width: `${share}%` }}
                      className={`h-full transition-all duration-300 ${getCourseSegmentColor(ratio)}`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Clean Tabular Breakdown Grid */}
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Credits Attempted
              </div>
              <div className="mt-0.5 font-mono-tabular text-xl font-semibold text-slate-900 dark:text-slate-100">
                {stats.totalCredits.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Grade Points Earned
              </div>
              <div className="mt-0.5 font-mono-tabular text-xl font-semibold text-slate-900 dark:text-slate-100">
                {stats.totalQualityPoints.toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Optional Previous Cumulative GPA & Credits Section */}
      <section
        aria-label="Previous cumulative GPA and credits"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5 surface-3d"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Cumulative GPA (CGPA)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Include prior semesters to track your overall standing
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdatePrevious({ ...previous, enabled: !previous.enabled })
            }
            aria-expanded={previous.enabled}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{previous.enabled ? 'Hide Prior' : 'Add Prior GPA'}</span>
            {previous.enabled ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {previous.enabled && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <div>
              <label
                htmlFor="prev-credits"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Previous Credits Completed
              </label>
              <input
                id="prev-credits"
                type="number"
                min="0"
                step="0.5"
                placeholder="e.g. 45"
                value={previous.credits}
                onChange={(e) =>
                  onUpdatePrevious({ ...previous, credits: e.target.value })
                }
                className={`mt-1.5 w-full rounded-lg border px-3 py-2 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 ${
                  stats.previousCreditsError
                    ? 'border-red-500 focus:ring-red-500/30'
                    : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/30'
                }`}
              />
              {stats.previousCreditsError && (
                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {stats.previousCreditsError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="prev-gpa"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Previous Cumulative GPA
              </label>
              <input
                id="prev-gpa"
                type="number"
                min="0"
                max={maxScale}
                step="0.01"
                placeholder={`0.00 – ${maxScale.toFixed(1)}`}
                value={previous.gpa}
                onChange={(e) =>
                  onUpdatePrevious({ ...previous, gpa: e.target.value })
                }
                className={`mt-1.5 w-full rounded-lg border px-3 py-2 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 ${
                  stats.previousGpaError
                    ? 'border-red-500 focus:ring-red-500/30'
                    : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/30'
                }`}
              />
              {stats.previousGpaError && (
                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                  {stats.previousGpaError}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Updated Cumulative Summary Row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Updated CGPA · {stats.cumulativeCredits.toFixed(2)} Total Credits
            </div>
            <div className="mt-0.5 font-display font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
              {stats.cumulativeGpa.toFixed(2)}
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${cgpaStyles.box}`}
          >
            <CgpaIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">{cgpaStanding.label}</span>
          </div>
        </div>
      </section>
    </div>
  );
}
