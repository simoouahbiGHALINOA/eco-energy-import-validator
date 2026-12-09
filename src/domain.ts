export interface EnergyInterval {
  meterId: string;
  intervalStart: string;
  intervalEnd: string;
  energyKwh: number;
}

export interface ImportIssue {
  field: string;
  code: "required" | "invalid_timestamp" | "invalid_interval" | "invalid_energy" | "duplicate_interval";
  message: string;
}

export interface RejectedInterval {
  row: number;
  issues: ImportIssue[];
}

export interface ImportReport {
  valid: boolean;
  accepted: EnergyInterval[];
  rejected: RejectedInterval[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeTimestamp(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(value);
  if (!parts) return null;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, offsetHourText, offsetMinuteText] = parts;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (
    month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1] ||
    hour > 23 || minute > 59 || second > 59 ||
    (offsetHourText !== undefined && (Number(offsetHourText) > 23 || Number(offsetMinuteText) > 59))
  ) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

export function validateImport(input: unknown): ImportReport {
  if (!isRecord(input) || !Array.isArray(input.readings)) {
    throw new TypeError("body must contain a readings array");
  }
  if (input.readings.length > 1000) {
    throw new RangeError("a batch may contain at most 1000 readings");
  }

  const accepted: EnergyInterval[] = [];
  const rejected: RejectedInterval[] = [];
  const seenIntervals = new Set<string>();

  input.readings.forEach((value, index) => {
    const issues: ImportIssue[] = [];
    if (!isRecord(value)) {
      rejected.push({
        row: index + 1,
        issues: [{ field: "reading", code: "required", message: "Reading must be an object" }],
      });
      return;
    }

    const meterId = typeof value.meterId === "string" ? value.meterId.trim().toUpperCase() : "";
    if (!meterId) {
      issues.push({ field: "meterId", code: "required", message: "Meter identifier is required" });
    }

    const intervalStart = normalizeTimestamp(value.intervalStart);
    if (!intervalStart) {
      issues.push({
        field: "intervalStart",
        code: "invalid_timestamp",
        message: "Start must be an ISO 8601 timestamp with a timezone",
      });
    }

    const intervalEnd = normalizeTimestamp(value.intervalEnd);
    if (!intervalEnd) {
      issues.push({
        field: "intervalEnd",
        code: "invalid_timestamp",
        message: "End must be an ISO 8601 timestamp with a timezone",
      });
    }

    if (intervalStart && intervalEnd) {
      const duration = Date.parse(intervalEnd) - Date.parse(intervalStart);
      if (duration <= 0 || duration > 24 * 60 * 60 * 1000) {
        issues.push({
          field: "intervalEnd",
          code: "invalid_interval",
          message: "Interval must be positive and no longer than 24 hours",
        });
      }
    }

    const energyKwh = value.energyKwh;
    if (typeof energyKwh !== "number" || !Number.isFinite(energyKwh) || energyKwh < 0) {
      issues.push({
        field: "energyKwh",
        code: "invalid_energy",
        message: "Imported energy must be a finite, non-negative kWh value",
      });
    }

    if (issues.length === 0 && intervalStart && intervalEnd && typeof energyKwh === "number") {
      const key = `${meterId}:${intervalStart}`;
      if (seenIntervals.has(key)) {
        issues.push({
          field: "intervalStart",
          code: "duplicate_interval",
          message: "Meter already has a reading for this interval start in the batch",
        });
      } else {
        seenIntervals.add(key);
        accepted.push({ meterId, intervalStart, intervalEnd, energyKwh });
      }
    }

    if (issues.length > 0) rejected.push({ row: index + 1, issues });
  });

  return { valid: rejected.length === 0, accepted, rejected };
}
