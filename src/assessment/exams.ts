/**
 * Final exams. None yet: the 77102 exam format is not mapped (no past exam read; /exam-map). Once one is, a
 * sitting is added here in its format, and its questions are src/content/exams/<id>/q1.yaml … q<count>.yaml (lint
 * checks that all of them exist). An exam page is built only when all its questions exist.
 */

export interface ExamSpec {
  id: string;
  title: string;
  /** the Hebrew name of the sitting, as on the university's exams */
  sitting: string;
  minutes: number;
  /** how many questions the exam has, and how many of them the student answers */
  count: number;
  answer: number;
  /** points of each question */
  points: number;
}

export const EXAMS: ExamSpec[] = [];

export const examById = (id: string) => EXAMS.find((e) => e.id === id);

/** `E-final-a-3` → { exam: 'final-a', n: 3 } */
export function parseExamId(id: string): { exam: string; n: number } | null {
  const m = id.match(/^E-(.+)-(\d+)$/);
  return m ? { exam: m[1], n: Number(m[2]) } : null;
}
