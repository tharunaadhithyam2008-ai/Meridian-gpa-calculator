import {
  Course,
  CourseCalculation,
  GpaStats,
  GradeOption,
  PreviousRecord,
  ScaleType,
  StandingInfo,
  TargetEstimate,
  TargetInput,
} from '../types/gpa';

export const GRADE_SCALES: Record<ScaleType, GradeOption[]> = {
  '4.0': [
    { letter: 'A+', points: 4.0, description: 'Exceptional' },
    { letter: 'A', points: 4.0, description: 'Excellent' },
    { letter: 'A-', points: 3.7, description: 'Near Excellent' },
    { letter: 'B+', points: 3.3, description: 'Very Good' },
    { letter: 'B', points: 3.0, description: 'Good' },
    { letter: 'B-', points: 2.7, description: 'Above Average' },
    { letter: 'C+', points: 2.3, description: 'High Average' },
    { letter: 'C', points: 2.0, description: 'Satisfactory' },
    { letter: 'D', points: 1.0, description: 'Minimal Pass' },
    { letter: 'F', points: 0.0, description: 'Fail' },
  ],
  '10.0': [
    { letter: 'O', points: 10.0, description: 'Outstanding' },
    { letter: 'A+', points: 9.0, description: 'Excellent' },
    { letter: 'A', points: 8.0, description: 'Very Good' },
    { letter: 'B+', points: 7.0, description: 'Good' },
    { letter: 'B', points: 6.0, description: 'Above Average' },
    { letter: 'C', points: 5.0, description: 'Average' },
    { letter: 'F', points: 0.0, description: 'Fail' },
  ],
};

export const SCALE_MAX: Record<ScaleType, number> = {
  '4.0': 4.0,
  '10.0': 10.0,
};

export function createSampleCourses(scale: ScaleType): Course[] {
  if (scale === '10.0') {
    return [
      { id: 'course-1', name: 'CS101 - Intro to Programming', credits: '4.0', grade: 'O' },
      { id: 'course-2', name: 'MATH201 - Linear Algebra', credits: '3.5', grade: 'A+' },
      { id: 'course-3', name: 'PHYS110 - Mechanics & Optics', credits: '3.0', grade: 'A' },
    ];
  }
  return [
    { id: 'course-1', name: 'CS101 - Intro to Programming', credits: '4.0', grade: 'A' },
    { id: 'course-2', name: 'MATH201 - Linear Algebra', credits: '3.5', grade: 'A-' },
    { id: 'course-3', name: 'PHYS110 - Mechanics & Optics', credits: '3.0', grade: 'B+' },
  ];
}

export function getGradePoint(scale: ScaleType, letter: string): number {
  const found = GRADE_SCALES[scale].find((g) => g.letter === letter);
  return found ? found.points : 0;
}

export function mapGradeBetweenScales(
  grade: string,
  fromScale: ScaleType,
  toScale: ScaleType
): string {
  if (fromScale === toScale) return grade;

  if (toScale === '10.0') {
    const map4to10: Record<string, string> = {
      'A+': 'O',
      A: 'O',
      'A-': 'A+',
      'B+': 'A',
      B: 'B+',
      'B-': 'B',
      'C+': 'B',
      C: 'C',
      D: 'C',
      F: 'F',
    };
    return map4to10[grade] ?? 'A';
  }

  const map10to4: Record<string, string> = {
    O: 'A+',
    'A+': 'A-',
    A: 'B+',
    'B+': 'B',
    B: 'C+',
    C: 'C',
    F: 'F',
  };
  return map10to4[grade] ?? 'B+';
}

export function parseCourseCredits(raw: string): {
  value: number;
  valid: boolean;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { value: 0, valid: false, error: 'Credits required' };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { value: 0, valid: false, error: 'Enter a valid number' };
  }
  if (num < 0) {
    return { value: 0, valid: false, error: 'Credits cannot be negative' };
  }
  if (num === 0) {
    return { value: 0, valid: false, error: 'Credits must be > 0' };
  }
  if (num > 20) {
    return { value: 0, valid: false, error: 'Max 20 credits per course' };
  }
  return { value: num, valid: true, error: null };
}

export function calculateGpaStats(
  courses: Course[],
  scale: ScaleType,
  previous: PreviousRecord
): GpaStats {
  let totalCredits = 0;
  let totalQualityPoints = 0;
  let hasValidationErrors = false;

  const courseResults: CourseCalculation[] = courses.map((course) => {
    const parsed = parseCourseCredits(course.credits);
    const gradePoint = getGradePoint(scale, course.grade);
    const qualityPoints = parsed.valid ? parsed.value * gradePoint : 0;

    if (!parsed.valid) {
      hasValidationErrors = true;
    } else {
      totalCredits += parsed.value;
      totalQualityPoints += qualityPoints;
    }

    return {
      id: course.id,
      name: course.name,
      credits: parsed.valid ? parsed.value : 0,
      creditsValid: parsed.valid,
      creditsError: parsed.error,
      gradeLetter: course.grade,
      gradePoint,
      qualityPoints,
    };
  });

  const semesterGpa = totalCredits > 0 ? totalQualityPoints / totalCredits : 0;

  // Validate optional previous cumulative GPA & credits
  let prevCredits = 0;
  let prevGpa = 0;
  let previousCreditsValid = true;
  let previousGpaValid = true;
  let previousCreditsError: string | null = null;
  let previousGpaError: string | null = null;
  const maxScale = SCALE_MAX[scale];

  if (previous.enabled) {
    const rawCr = previous.credits.trim();
    const rawGpa = previous.gpa.trim();

    if (rawCr !== '') {
      const crNum = Number(rawCr);
      if (!Number.isFinite(crNum) || crNum < 0) {
        previousCreditsValid = false;
        previousCreditsError = 'Credits cannot be negative';
      } else {
        prevCredits = crNum;
      }
    }

    if (rawGpa !== '') {
      const gpaNum = Number(rawGpa);
      if (!Number.isFinite(gpaNum) || gpaNum < 0) {
        previousGpaValid = false;
        previousGpaError = 'GPA cannot be negative';
      } else if (gpaNum > maxScale) {
        previousGpaValid = false;
        previousGpaError = `Cannot exceed ${maxScale.toFixed(1)}`;
      } else {
        prevGpa = gpaNum;
      }
    }
  }

  const prevQualityPoints =
    previous.enabled && previousCreditsValid && previousGpaValid ? prevCredits * prevGpa : 0;
  const validPrevCredits =
    previous.enabled && previousCreditsValid && previousGpaValid ? prevCredits : 0;

  const cumulativeCredits = totalCredits + validPrevCredits;
  const cumulativeQualityPoints = totalQualityPoints + prevQualityPoints;
  const cumulativeGpa =
    cumulativeCredits > 0 ? cumulativeQualityPoints / cumulativeCredits : 0;

  return {
    courseResults,
    totalCredits,
    totalQualityPoints,
    semesterGpa,
    hasValidCourses: totalCredits > 0,
    hasValidationErrors,
    previousCreditsValid,
    previousGpaValid,
    previousCreditsError,
    previousGpaError,
    cumulativeCredits,
    cumulativeQualityPoints,
    cumulativeGpa,
  };
}

export function calculateTargetGpa(
  stats: GpaStats,
  target: TargetInput,
  scale: ScaleType
): TargetEstimate {
  const maxScale = SCALE_MAX[scale];
  const rawDesired = target.desiredCgpa.trim();
  const rawUpcoming = target.upcomingCredits.trim();

  let desiredError: string | null = null;
  let creditsError: string | null = null;

  const desired = Number(rawDesired);
  const upcoming = Number(rawUpcoming);

  if (rawDesired === '' || !Number.isFinite(desired) || desired < 0) {
    desiredError = 'Enter a non-negative target GPA';
  } else if (desired > maxScale) {
    desiredError = `Target cannot exceed ${maxScale.toFixed(1)}`;
  }

  if (rawUpcoming === '' || !Number.isFinite(upcoming) || upcoming <= 0) {
    creditsError = 'Enter upcoming credits > 0';
  }

  if (desiredError || creditsError) {
    return {
      valid: false,
      desiredError,
      creditsError,
      requiredGpa: null,
      status: 'invalid',
      maxPossibleCgpa: null,
    };
  }

  const currentCredits = stats.cumulativeCredits;
  const currentPoints = stats.cumulativeQualityPoints;
  const totalFutureCredits = currentCredits + upcoming;
  const neededPoints = desired * totalFutureCredits - currentPoints;
  const requiredGpa = neededPoints / upcoming;
  const maxPossibleCgpa = (currentPoints + maxScale * upcoming) / totalFutureCredits;

  if (requiredGpa <= 0) {
    return {
      valid: true,
      desiredError: null,
      creditsError: null,
      requiredGpa: 0,
      status: 'exceeded',
      maxPossibleCgpa,
    };
  }

  if (requiredGpa > maxScale) {
    return {
      valid: true,
      desiredError: null,
      creditsError: null,
      requiredGpa,
      status: 'unreachable',
      maxPossibleCgpa,
    };
  }

  return {
    valid: true,
    desiredError: null,
    creditsError: null,
    requiredGpa,
    status: 'achievable',
    maxPossibleCgpa,
  };
}

export function getStandingInfo(
  gpa: number,
  hasCredits: boolean,
  scale: ScaleType
): StandingInfo {
  if (!hasCredits) {
    return {
      label: 'No Credits Logged',
      tone: 'neutral',
      detail: 'Add courses with positive credits to calculate standing.',
    };
  }

  const ratio = gpa / SCALE_MAX[scale];

  if (ratio >= 0.875) {
    // >= 3.50 on 4.0, >= 8.75 on 10.0
    return {
      label: 'High Distinction',
      tone: 'distinction',
      detail: 'Top academic tier performance.',
    };
  }
  if (ratio >= 0.725) {
    // >= 2.90 on 4.0, >= 7.25 on 10.0
    return {
      label: 'Good Standing',
      tone: 'good',
      detail: 'Solid upward academic trajectory.',
    };
  }
  if (ratio >= 0.5) {
    // >= 2.00 on 4.0, >= 5.00 on 10.0
    return {
      label: 'Satisfactory',
      tone: 'satisfactory',
      detail: 'Passing standing with room to climb.',
    };
  }

  return {
    label: 'Needs Improvement',
    tone: 'warning',
    detail: 'Consider using the Target Estimator to plan recovery.',
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvReport(
  stats: GpaStats,
  scale: ScaleType,
  previous: PreviousRecord
): string {
  const lines: string[] = [];
  lines.push(['Grading Scale', `${scale} Scale`].map(escapeCsvCell).join(','));
  lines.push('');
  lines.push(
    ['Course Name / Code', 'Credit Hours', 'Grade Letter', 'Grade Points', 'Quality Points']
      .map(escapeCsvCell)
      .join(',')
  );

  for (const row of stats.courseResults) {
    lines.push(
      [
        row.name.trim() || 'Untitled Course',
        row.creditsValid ? row.credits.toFixed(2) : 'Invalid',
        row.gradeLetter,
        row.gradePoint.toFixed(2),
        row.qualityPoints.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push(['Semester Total Credits', stats.totalCredits.toFixed(2)].map(escapeCsvCell).join(','));
  lines.push(
    ['Semester Grade Points Earned', stats.totalQualityPoints.toFixed(2)]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push(['Semester GPA', stats.semesterGpa.toFixed(2)].map(escapeCsvCell).join(','));

  if (previous.enabled) {
    lines.push('');
    lines.push(
      ['Previous Credits', Number(previous.credits || 0).toFixed(2)].map(escapeCsvCell).join(',')
    );
    lines.push(
      ['Previous Cumulative GPA', Number(previous.gpa || 0).toFixed(2)].map(escapeCsvCell).join(',')
    );
    lines.push(
      ['Updated Cumulative Credits', stats.cumulativeCredits.toFixed(2)]
        .map(escapeCsvCell)
        .join(',')
    );
    lines.push(
      ['Updated Cumulative GPA (CGPA)', stats.cumulativeGpa.toFixed(2)]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\n');
}
