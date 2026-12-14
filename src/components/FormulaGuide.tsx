import { ScaleType } from '../types/gpa';
import { GRADE_SCALES } from '../utils/gpaCalculator';

interface FormulaGuideProps {
  scale: ScaleType;
}

export default function FormulaGuide({ scale }: FormulaGuideProps) {
  const activeScale = GRADE_SCALES[scale];

  return (
    <section
      id="formula"
      aria-label="GPA formula and grading scale reference"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5 sm:p-6 surface-3d"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            How the GPA Formula Works
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Semester GPA is computed as a credit-weighted average: each course&apos;s numeric grade
            point is multiplied by its credit hours to produce Quality Points, then divided by total
            credits attempted.
          </p>

          <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 font-mono-tabular text-xs text-slate-800 dark:text-slate-200">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Semester GPA = </span>
              <span>&Sigma;(Credits &times; Grade Point) / &Sigma;(Credits)</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Updated CGPA = </span>
              <span>(Prior Points + Sem Points) / (Prior Cr + Sem Cr)</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Required GPA = </span>
              <span>(Target &times; Future Cr &minus; Current Pts) / Upcoming Cr</span>
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Active {scale} Grading Scale Mapping
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Switch between 4.0 and 10-point scales anytime in the workspace toolbar. All courses and
            settings auto-save locally in your browser.
          </p>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {activeScale.map((item) => (
              <div
                key={item.letter}
                className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-xs"
              >
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {item.letter}
                </span>
                <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                  {item.points.toFixed(scale === '4.0' ? 1 : 0)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
