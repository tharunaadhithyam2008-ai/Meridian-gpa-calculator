export type ScaleType = '4.0' | '10.0';

export interface GradeOption {
  letter: string;
  points: number;
  description: string;
}

export interface Course {
  id: string;
  name: string;
  credits: string; // Stored as string so empty/decimal input editing stays natural
  grade: string;
}

export interface PreviousRecord {
  enabled: boolean;
  credits: string;
  gpa: string;
}

export interface TargetInput {
  desiredCgpa: string;
  upcomingCredits: string;
}

export type StandingTone = 'distinction' | 'good' | 'satisfactory' | 'warning' | 'neutral';

export interface StandingInfo {
  label: string;
  tone: StandingTone;
  detail: string;
}

export interface CourseCalculation {
  id: string;
  name: string;
  credits: number;
  creditsValid: boolean;
  creditsError: string | null;
  gradeLetter: string;
  gradePoint: number;
  qualityPoints: number;
}

export interface GpaStats {
  courseResults: CourseCalculation[];
  totalCredits: number;
  totalQualityPoints: number;
  semesterGpa: number;
  hasValidCourses: boolean;
  hasValidationErrors: boolean;
  previousCreditsValid: boolean;
  previousGpaValid: boolean;
  previousCreditsError: string | null;
  previousGpaError: string | null;
  cumulativeCredits: number;
  cumulativeQualityPoints: number;
  cumulativeGpa: number;
}

export interface TargetEstimate {
  valid: boolean;
  desiredError: string | null;
  creditsError: string | null;
  requiredGpa: number | null;
  status: 'achievable' | 'exceeded' | 'unreachable' | 'invalid';
  maxPossibleCgpa: number | null;
}

export interface PersistedState {
  scale: ScaleType;
  courses: Course[];
  previous: PreviousRecord;
  target: TargetInput;
  theme: 'light' | 'dark';
}
