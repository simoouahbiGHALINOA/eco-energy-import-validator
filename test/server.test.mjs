import test from "node:test";
import assert from "node:assert/strict";
import { validateImport } from "../dist/domain.js";

const validInterval = {
  meterId: " meter-204 ",
  intervalStart: "2026-06-15T10:00:00Z",
  intervalEnd: "2026-06-15T10:15:00Z",
  energyKwh: 1.72,
};

test("normalizes a valid interval and preserves its energy quantity", () => {
  const report = validateImport({ readings: [validInterval] });

  assert.equal(report.valid, true);
  assert.deepEqual(report.accepted, [{
    meterId: "METER-204",
    intervalStart: "2026-06-15T10:00:00.000Z",
    intervalEnd: "2026-06-15T10:15:00.000Z",
    energyKwh: 1.72,
  }]);
  assert.deepEqual(report.rejected, []);
});

test("rejects negative energy, timezone-free timestamps, and reversed intervals by field", () => {
  const report = validateImport({
    readings: [
      { ...validInterval, intervalStart: "2026-06-15T10:15:00", energyKwh: -0.5 },
      {
        ...validInterval,
        intervalStart: "2026-06-15T10:15:00Z",
        intervalEnd: "2026-06-15T10:00:00Z",
      },
    ],
  });

  assert.equal(report.valid, false);
  assert.deepEqual(report.rejected.map(({ issues }) => issues.map(({ field, code }) => [field, code])), [
    [["intervalStart", "invalid_timestamp"], ["energyKwh", "invalid_energy"]],
    [["intervalEnd", "invalid_interval"]],
  ]);
});

test("rejects repeated meter interval starts without dropping other meters", () => {
  const report = validateImport({
    readings: [
      validInterval,
      { ...validInterval, energyKwh: 1.8 },
      { ...validInterval, meterId: "meter-205" },
    ],
  });

  assert.equal(report.accepted.length, 2);
  assert.deepEqual(report.rejected, [{
    row: 2,
    issues: [{
      field: "intervalStart",
      code: "duplicate_interval",
      message: "Meter already has a reading for this interval start in the batch",
    }],
  }]);
});

test("rejects malformed batches and caps rows before processing", () => {
  assert.throws(() => validateImport({ readings: "not-an-array" }), /readings array/);
  assert.throws(() => validateImport({ readings: Array(1001).fill(validInterval) }), /at most 1000/);
});
