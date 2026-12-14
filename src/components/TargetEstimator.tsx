import { AlertCircle, CheckCircle2, Target } from 'lucide-react';
import { GpaStats, ScaleType, TargetInput } from '../types/gpa';
import { SCALE_MAX, calculateTargetGpa } from '../utils/gpaCalculator';

interface TargetEstimatorProps {
  stats: GpaStats;
  scale: ScaleType;
  target: TargetInput;
  onUpdateTarget: (next: TargetInput) => void;
}

export default function TargetEstimator({
  stats,
  scale,
  target,
  onUpdateTarget,
}: TargetEstimatorProps) {
  const maxScale = SCALE_MAX[scale];
  const estimate = calculateTargetGpa(stats, target, scale);

  const reqRatio =
    estimate.valid && estimate.requiredGpa !== null
      ? Math.min(100, Math.max(0, (estimate.requiredGpa / maxScale) * 100))
      : 0;

  const upcomingNum = Number(target.upcomingCredits.trim());
  const hasUpcoming = Number.isFinite(upcomingNum) && upcomingNum > 0;
  const scenarios = hasUpcoming
    ? [
        { label: 'B / Avg', gpa: scale === '4.0' ? 3.0 : 7.0 },
        { label: 'Distinction', gpa: scale === '4.0' ? 3.7 : 9.0 },
        { label: 'Perfect', gpa: maxScale },
      ].map((s) => ({
        ...s,
        resultingCgpa:
          (stats.cumulativeQualityPoints + s.gpa * upcomingNum) /
          (stats.cumulativeCredits + upcomingNum),
      }))
    : [];

  return (
    <section
      id="estimator"
      aria-label="What-If and Target GPA Estimator"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5 sm:p-6 surface-3d"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            What-If / Target GPA Estimator
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Calculate the minimum average GPA required next semester to hit your desired CGPA
          </p>
        </div>
        <Target className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="desired-cgpa"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Desired Target CGPA (0.00 – {maxScale.toFixed(1)})
          </label>
          <input
            id="desired-cgpa"
            type="number"
            min="0"
            max={maxScale}
            step="0.05"
            value={target.desiredCgpa}
            placeholder={scale === '4.0' ? '3.75' : '8.80'}
            onChange={(e) =>
              onUpdateTarget({ ...target, desiredCgpa: e.target.value })
            }
            className={`mt-1.5 w-full rounded-lg border px-3 py-2 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 min-h-[42px] ${
              estimate.desiredError
                ? 'border-red-500 focus:ring-red-500/30'
                : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/30'
            }`}
          />
          {estimate.desiredError && (
            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
              {estimate.desiredError}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="upcoming-credits"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Upcoming Semester Credits
          </label>
          <input
            id="upcoming-credits"
            type="number"
            min="0.5"
            step="0.5"
            value={target.upcomingCredits}
            placeholder="15"
            onChange={(e) =>
              onUpdateTarget({ ...target, upcomingCredits: e.target.value })
            }
            className={`mt-1.5 w-full rounded-lg border px-3 py-2 font-mono-tabular text-sm bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 min-h-[42px] ${
              estimate.creditsError
                ? 'border-red-500 focus:ring-red-500/30'
                : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/30'
            }`}
          />
          {estimate.creditsError && (
            <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
              {estimate.creditsError}
            </p>
          )}
        </div>
      </div>

      {/* Estimator Output */}
      <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-4">
        {!estimate.valid || estimate.requiredGpa === null ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Enter a valid target CGPA and upcoming credits to compute the required semester GPA.
          </p>
        ) : (
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Minimum Next-Semester GPA Needed
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span
                    className={`font-display font-mono-tabular text-3xl font-bold ${
                      estimate.status === 'unreachable'
                        ? 'text-red-600 dark:text-red-400'
                        : estimate.status === 'exceeded'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-blue-600 dark:text-blue-400'
                    }`}
                  >
                    {estimate.requiredGpa.toFixed(2)}
                  </span>
                  <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                    / {maxScale.toFixed(1)}
                  </span>
                </div>
              </div>

              {estimate.status === 'achievable' && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-blue-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Achievable Target</span>
                </div>
              )}

              {estimate.status === 'exceeded' && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Goal Already Exceeded</span>
                </div>
              )}

              {estimate.status === 'unreachable' && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-1.5 text-xs font-semibold text-red-800 dark:text-red-300">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Exceeds {maxScale.toFixed(1)} Cap</span>
                </div>
              )}
            </div>

            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  estimate.status === 'unreachable'
                    ? 'bg-red-600 dark:bg-red-500'
                    : estimate.status === 'exceeded'
                    ? 'bg-emerald-600 dark:bg-emerald-500'
                    : 'bg-blue-600 dark:bg-blue-500'
                }`}
                style={{ width: `${reqRatio}%` }}
              />
            </div>

            {estimate.status === 'unreachable' && estimate.maxPossibleCgpa !== null && (
              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
                Even a perfect{' '}
                <span className="font-mono-tabular font-semibold">{maxScale.toFixed(2)}</span> next
                semester yields a maximum CGPA of{' '}
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {estimate.maxPossibleCgpa.toFixed(2)}
                </span>
                .
              </p>
            )}

            {estimate.status === 'exceeded' && (
              <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
                Your current cumulative standing already satisfies this target for the upcoming{' '}
                <span className="font-mono-tabular font-semibold">{target.upcomingCredits}</span>{' '}
                credits.
              </p>
            )}

            {/* Quick 3-Scenario Next-Semester Outcome Strip */}
            {scenarios.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-200 dark:border-slate-800 pt-3.5">
                {scenarios.map((sc) => (
                  <div
                    key={sc.label}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-2.5 py-2"
                  >
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      If {sc.gpa.toFixed(1)} ({sc.label})
                    </div>
                    <div className="mt-0.5 font-mono-tabular text-sm font-bold text-slate-900 dark:text-slate-100">
                      {sc.resultingCgpa.toFixed(2)} CGPA
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
