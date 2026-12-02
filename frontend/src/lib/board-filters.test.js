import assert from "node:assert/strict";
import test from "node:test";
import { filterBoardColumns } from "./board-filters.js";

const columns = [
  {
    id: "todo",
    tasks: [
      { title: "Diseñar navegación", priority: "Alta" },
      { title: "Escribir contenido", priority: "Media" },
    ],
  },
  {
    id: "doing",
    tasks: [{ title: "Diseñar componentes", priority: "Alta" }],
  },
  {
    id: "done",
    tasks: [{ title: "Revisar contenido", priority: "Baja" }],
  },
];

test("filters tasks by title without hiding their columns", () => {
  const result = filterBoardColumns(columns, { search: " DISEÑAR " });
  assert.equal(result.taskCount, 2);
  assert.deepEqual(result.columns.map((column) => column.visibleTasks.length), [1, 1, 0]);
});

test("combines priority and state filters", () => {
  const result = filterBoardColumns(columns, { priority: "Alta", status: "doing" });
  assert.equal(result.taskCount, 1);
  assert.equal(result.columns[1].visibleTasks[0].title, "Diseñar componentes");
});

test("returns zero when no task matches all active filters", () => {
  const result = filterBoardColumns(columns, {
    search: "No existe",
    priority: "Alta",
    status: "done",
  });
  assert.equal(result.taskCount, 0);
});
