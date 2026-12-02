import { Router } from "express";
import { recordDenied } from "../middleware/authenticate.js";
import { requireTaskOwnership } from "../middleware/ownership.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedFields = new Set(["title", "description", "priority", "dueDate", "columnId"]);

function isValidDueDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseTaskPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Los datos de la tarea no son válidos." };
  }
  const keys = Object.keys(body);
  if (!keys.length || keys.some((key) => !allowedFields.has(key))) {
    return { error: "Incluye solo los campos editables de la tarea." };
  }

  const value = {};
  if (Object.hasOwn(body, "title")) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 200) {
      return { error: "El título es obligatorio y debe tener hasta 200 caracteres." };
    }
    value.title = title;
  }
  if (Object.hasOwn(body, "description")) {
    if (body.description !== null && typeof body.description !== "string") {
      return { error: "La descripción debe ser texto." };
    }
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (description.length > 2000) {
      return { error: "La descripción debe tener hasta 2000 caracteres." };
    }
    value.description = description || null;
  }
  if (Object.hasOwn(body, "priority")) {
    if (!["Alta", "Media", "Baja"].includes(body.priority)) {
      return { error: "La prioridad no es válida." };
    }
    value.priority = body.priority;
  }
  if (Object.hasOwn(body, "dueDate")) {
    if (body.dueDate !== null && !isValidDueDate(body.dueDate)) {
      return { error: "La fecha límite no es válida." };
    }
    value.dueDate = body.dueDate;
  }
  if (Object.hasOwn(body, "columnId")) {
    if (typeof body.columnId !== "string" || !uuidPattern.test(body.columnId)) {
      return { error: "La columna no es válida." };
    }
    value.columnId = body.columnId;
  }
  return { value };
}

async function repositionTask(client, { taskId, userId, columnId, position }) {
  const taskResult = await client.query(
    `SELECT t.id, t.column_id, t.position, c.board_id
     FROM kanba.tasks t
     JOIN kanba.columns c ON c.id = t.column_id
     JOIN kanba.boards b ON b.id = c.board_id
     WHERE t.id = $1 AND b.user_id = $2`,
    [taskId, userId],
  );
  const task = taskResult.rows[0];
  if (!task) return { error: "not_found" };

  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [task.board_id]);
  const lockedTaskResult = await client.query(
    `SELECT t.id, t.column_id, t.position, c.board_id
     FROM kanba.tasks t
     JOIN kanba.columns c ON c.id = t.column_id
     JOIN kanba.boards b ON b.id = c.board_id
     WHERE t.id = $1 AND b.user_id = $2
     FOR UPDATE OF t`,
    [taskId, userId],
  );
  const lockedTask = lockedTaskResult.rows[0];
  if (!lockedTask) return { error: "not_found" };

  const destinationResult = await client.query(
    `SELECT c.id
     FROM kanba.columns c
     JOIN kanba.boards b ON b.id = c.board_id
     WHERE c.id = $1 AND c.board_id = $2 AND b.user_id = $3
     `,
    [columnId, lockedTask.board_id, userId],
  );
  if (!destinationResult.rows[0]) return { error: "invalid_destination" };

  const sourceColumnId = lockedTask.column_id;
  const sameColumn = sourceColumnId === columnId;
  if (sameColumn && position === undefined) {
    return { task, changed: false };
  }

  const columnIds = [...new Set([sourceColumnId, columnId])].sort();
  await client.query(
    `SELECT id
     FROM kanba.columns
     WHERE id = ANY($1::uuid[])
     ORDER BY id
     FOR UPDATE`,
    [columnIds],
  );

  const sourceTasksResult = await client.query(
    `SELECT id FROM kanba.tasks
     WHERE column_id = $1
     ORDER BY position, id
     FOR UPDATE`,
    [sourceColumnId],
  );
  const sourceTasks = sourceTasksResult.rows.map((row) => row.id);
  const sourceWithoutTask = sourceTasks.filter((id) => id !== taskId);
  const destinationTasks = sameColumn
    ? sourceWithoutTask
    : (await client.query(
        `SELECT id FROM kanba.tasks
         WHERE column_id = $1
         ORDER BY position, id
         FOR UPDATE`,
        [columnId],
      )).rows.map((row) => row.id);
  const destinationPosition = Math.max(
    0,
    Math.min(position ?? destinationTasks.length, destinationTasks.length),
  );
  destinationTasks.splice(destinationPosition, 0, taskId);

  if (!sameColumn) {
    await client.query(
      `UPDATE kanba.tasks AS task
       SET position = ordered.position - 1
       FROM unnest($1::uuid[]) WITH ORDINALITY AS ordered(id, position)
       WHERE task.id = ordered.id`,
      [sourceWithoutTask],
    );
  }

  await client.query(
    `UPDATE kanba.tasks AS task
     SET column_id = $1, position = ordered.position - 1
     FROM unnest($2::uuid[]) WITH ORDINALITY AS ordered(id, position)
     WHERE task.id = ordered.id`,
    [columnId, destinationTasks],
  );
  return { task: { ...lockedTask, column_id: columnId, position: destinationPosition }, changed: true };
}

async function withTaskTransaction(pool, response, next, operation) {
  const client = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query("BEGIN");
    transactionStarted = true;
    const result = await operation(client);
    if (result.error === "not_found") {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return response.status(404).json({ message: "Tarea no encontrada" });
    }
    if (result.error === "invalid_destination") {
      await client.query("ROLLBACK");
      transactionStarted = false;
      return response.status(404).json({ message: "Columna no encontrada" });
    }
    await client.query("COMMIT");
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) await client.query("ROLLBACK");
    return next(error);
  } finally {
    client.release();
  }
}

function taskResponse(task) {
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    priority: task.priority,
    dueDate: task.due_date instanceof Date
      ? task.due_date.toISOString().slice(0, 10)
      : task.due_date,
    columnId: task.column_id,
    position: task.position,
    createdAt: task.created_at,
  };
}

export function createTaskRouter(pool) {
  const router = Router();
  const ownsTask = requireTaskOwnership(pool);

  router.patch("/:taskId/move", ownsTask, async (request, response, next) => {
    const { columnId, position } = request.body ?? {};
    if (
      typeof columnId !== "string" ||
      !uuidPattern.test(columnId) ||
      (position !== undefined && (!Number.isInteger(position) || position < 0))
    ) {
      return response.status(400).json({ message: "El destino de la tarea no es válido." });
    }
    if (position === undefined) {
      return response.status(400).json({ message: "La posición de la tarea es obligatoria." });
    }

    return withTaskTransaction(pool, response, next, async (client) => {
      const moved = await repositionTask(client, {
        taskId: request.params.taskId,
        userId: request.auth.userId,
        columnId,
        position,
      });
      if (moved.error === "invalid_destination") {
        await recordDenied(pool, request.auth.userId);
      }
      if (moved.error) return moved;
      const result = await client.query(
        `SELECT id, title, description, priority, due_date, column_id, position, created_at
         FROM kanba.tasks WHERE id = $1`,
        [request.params.taskId],
      );
      return { task: taskResponse(result.rows[0]) };
    }).then((result) => result?.task ? response.json({ task: result.task }) : result);
  });

  router.patch("/:taskId", ownsTask, async (request, response, next) => {
    const parsed = parseTaskPatch(request.body);
    if (parsed.error) {
      return response.status(400).json({ message: parsed.error });
    }

    return withTaskTransaction(pool, response, next, async (client) => {
      let movedTask = null;
      if (parsed.value.columnId !== undefined) {
        const moved = await repositionTask(client, {
          taskId: request.params.taskId,
          userId: request.auth.userId,
          columnId: parsed.value.columnId,
        });
        if (moved.error === "invalid_destination") {
          await recordDenied(pool, request.auth.userId);
        }
        if (moved.error) return moved;
        movedTask = moved.task;
      }

      const fields = {
        title: "title",
        description: "description",
        priority: "priority",
        dueDate: "due_date",
      };
      const values = [request.params.taskId, request.auth.userId];
      const assignments = [];
      for (const [field, column] of Object.entries(fields)) {
        if (Object.hasOwn(parsed.value, field)) {
          values.push(parsed.value[field]);
          assignments.push(`${column} = $${values.length}`);
        }
      }
      if (assignments.length) {
        const result = await client.query(
          `UPDATE kanba.tasks AS task
           SET ${assignments.join(", ")}
           FROM kanba.columns AS task_column
           JOIN kanba.boards AS board ON board.id = task_column.board_id
           WHERE task.id = $1
             AND task.column_id = task_column.id
             AND board.user_id = $2
           RETURNING task.id, task.title, task.description, task.priority,
                      task.due_date, task.column_id, task.position, task.created_at`,
          values,
        );
        if (!result.rows[0]) return { error: "not_found" };
        return { task: taskResponse(result.rows[0]) };
      }

      if (!movedTask) return { error: "no_changes" };
      const result = await client.query(
        `SELECT id, title, description, priority, due_date, column_id, position, created_at
         FROM kanba.tasks WHERE id = $1`,
        [request.params.taskId],
      );
      return { task: taskResponse(result.rows[0]) };
    }).then((result) => {
      if (result?.error === "no_changes") {
        return response.status(400).json({ message: "No hay cambios para guardar." });
      }
      if (result?.task) return response.json({ task: result.task });
      return result;
    });
  });

  router.delete("/:taskId", ownsTask, async (request, response, next) => {
    try {
      const result = await pool.query(
        `DELETE FROM kanba.tasks AS task
         USING kanba.columns AS task_column, kanba.boards AS board
         WHERE task.id = $1
           AND task.column_id = task_column.id
           AND task_column.board_id = board.id
           AND board.user_id = $2
         RETURNING task.id`,
        [request.params.taskId, request.auth.userId],
      );
      if (!result.rows[0]) {
        return response.status(404).json({ message: "Tarea no encontrada" });
      }
      return response.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
