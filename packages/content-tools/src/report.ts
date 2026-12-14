import type { ContentError } from './errors.ts';

/** Collects errors and warnings from the checks. */
export class Report {
  readonly errors: ContentError[] = [];
  readonly warnings: ContentError[] = [];
  /** The warnings that the verification report also lists as anomalies. */
  readonly anomalies: ContentError[] = [];

  error(file: string, id: string, field: string, problem: string): void {
    this.errors.push({ file, id, field, problem });
  }

  warn(file: string, id: string, field: string, problem: string): void {
    this.warnings.push({ file, id, field, problem });
  }

  /** A warning that is also an anomaly of the verification report. */
  anomaly(file: string, id: string, field: string, problem: string): void {
    this.warn(file, id, field, problem);
    this.anomalies.push({ file, id, field, problem });
  }
}
