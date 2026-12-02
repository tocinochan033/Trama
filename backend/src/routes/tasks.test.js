import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { parseTaskPatch } from "./tasks.js";

test("task update accepts metadata, priority, date, and a valid target column", () => {
  const columnId = randomUUID();
  const result = parseTaskPatch({
    title: "  Preparar entrega  ",
    description: "  Detalles  ",
    priority: "Alta",
    dueDate: "2026-12-10",
    columnId,
  });

  assert.deepEqual(result, {
    value: {
      title: "Preparar entrega",
      description: "Detalles",
      priority: "Alta",
      dueDate: "2026-12-10",
      columnId,
    },
  });
});

test("task update rejects invalid titles, priority, impossible dates, and extra fields", () => {
  assert.ok(parseTaskPatch({ title: " " }).error);
  assert.ok(parseTaskPatch({ priority: "Urgente" }).error);
  assert.ok(parseTaskPatch({ dueDate: "2026-02-30" }).error);
  assert.ok(parseTaskPatch({ title: "Tarea", userId: randomUUID() }).error);
});

test("task update accepts clearing optional values", () => {
  assert.deepEqual(parseTaskPatch({ description: null, dueDate: null }), {
    value: { description: null, dueDate: null },
  });
});
