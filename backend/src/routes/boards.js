import { Router } from "express";
import { recordDenied } from "../middleware/authenticate.js";
import { requireBoardOwnership } from "../middleware/ownership.js";

function parseBoardInput(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (
    body?.description !== undefined &&
    body.description !== null &&
    typeof body.description !== "string"
  ) {
    return { error: "La descripción debe ser texto." };
  }
  const description =
    typeof body?.description === "string" && body.description.trim()
      ? body.description.trim()
      : null;

  if (!name || name.length > 100) {
    return { error: "El nombre del tablero es obligatorio y debe tener hasta 100 caracteres." };
  }
  if (description && description.length > 1000) {
    return { error: "La descripción debe tener hasta 1000 caracteres." };
  }
  return { value: { name, description } };
}

function parseTaskInput(body) {
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (
    body?.description !== undefined &&
    body.description !== null &&
    typeof body.description !== "string"
  ) {
    return { error: "La descripción debe ser texto." };
  }
  if (body?.columnId !== undefined && body.columnId !== null && typeof body.columnId !== "string") {
    return { error: "Columna no encontrada" };
  }
  const description =
    typeof body?.description === "string" && body.description.trim()
      ? body.description.trim()
      : null;
  const columnId =
    typeof body?.columnId === "string" && body.columnId.trim()
      ? body.columnId.trim()
      : null;
  const priority = body?.priority ?? "Media";
  const dueDate = body?.dueDate ?? null;

  if (!title || title.length > 200) {
    return { error: "El título es obligatorio y debe tener hasta 200 caracteres." };
  }
  if (description && description.length > 2000) {
    return { error: "La descripción debe tener hasta 2000 caracteres." };
  }
  if (columnId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(columnId)) {
    return { error: "Columna no encontrada" };
  }
  if (!["Alta", "Media", "Baja"].includes(priority)) {
    return { error: "La prioridad no es válida." };
  }
  if (dueDate !== null && !isValidDueDate(dueDate)) {
    return { error: "La fecha límite no es válida." };
  }
  return { value: { title, description, columnId, priority, dueDate } };
}

function isValidDueDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function createBoardRouter(pool) {
  const router = Router();
  const ownsBoard = requireBoardOwnership(pool);

  router.get("/", async (request, response, next) => {
    try {
      const result = await pool.query(
        `SELECT
           b.id,
           b.name,
           b.description,
           b.created_at AS "createdAt",
           COUNT(t.id)::int AS "taskCount",
           COUNT(t.id) FILTER (WHERE c.position = 2)::int AS "completedCount"
         FROM kanba.boards b
         LEFT JOIN kanba.columns c ON c.board_id = b.id
         LEFT JOIN kanba.tasks t ON t.column_id = c.id
         WHERE b.user_id = $1
         GROUP BY b.id
         ORDER BY b.created_at DESC`,
        [request.auth.userId],
      );
      return response.json({ boards: result.rows });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/", async (request, response, next) => {
    const parsed = parseBoardInput(request.body);
    if (parsed.error) {
      return response.status(400).json({ message: parsed.error });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const boardResult = await client.query(
        `INSERT INTO kanba.boards (user_id, name, description)
         VALUES ($1, $2, $3)
         RETURNING id, name, description, created_at AS "createdAt"`,
        [request.auth.userId, parsed.value.name, parsed.value.description],
      );
      const columnsResult = await client.query(
        `INSERT INTO kanba.columns (board_id, name, position)
         VALUES
           ($1, 'Por hacer', 0),
           ($1, 'En progreso', 1),
           ($1, 'Hecho', 2)
         RETURNING id, name, position`,
        [boardResult.rows[0].id],
      );
      await client.query("COMMIT");
      return response.status(201).json({
        board: { ...boardResult.rows[0], columns: columnsResult.rows },
      });
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
  });

  router.patch("/:boardId", ownsBoard, async (request, response, next) => {
    const parsed = parseBoardInput(request.body);
    if (parsed.error) {
      return response.status(400).json({ message: parsed.error });
    }

    try {
      const result = await pool.query(
        `UPDATE kanba.boards
         SET name = $3, description = $4
         WHERE id = $1 AND user_id = $2
         RETURNING id, name, description, created_at AS "createdAt"`,
        [request.params.boardId, request.auth.userId, parsed.value.name, parsed.value.description],
      );
      if (!result.rows[0]) {
        return response.status(404).json({ message: "Tablero no encontrado" });
      }
      return response.json({ board: result.rows[0] });
    } catch (error) {
      return next(error);
    }
  });

  router.delete("/:boardId", ownsBoard, async (request, response, next) => {
    try {
      const result = await pool.query(
        "DELETE FROM kanba.boards WHERE id = $1 AND user_id = $2 RETURNING id",
        [request.params.boardId, request.auth.userId],
      );
      if (!result.rows[0]) {
        return response.status(404).json({ message: "Tablero no encontrado" });
      }
      return response.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  router.get("/:boardId", requireBoardOwnership(pool, { includeBoard: true }), (request, response) => {
    const { boards, ...board } = request.board;
    return response.json({ board, boards });
  });

  router.post("/:boardId/tasks", ownsBoard, async (request, response, next) => {
    const parsed = parseTaskInput(request.body);
    if (parsed.error) {
      const status = parsed.error === "Columna no encontrada" ? 404 : 400;
      if (status === 404) await recordDenied(pool, request.auth.userId);
      return response.status(status).json({ message: parsed.error });
    }

    const client = await pool.connect();
    let transactionStarted = false;
    try {
      await client.query("BEGIN");
      transactionStarted = true;
      const columnResult = await client.query(
        `SELECT id
         FROM kanba.columns
         WHERE board_id = $1
           AND id = COALESCE(
             $2::uuid,
             (SELECT id FROM kanba.columns WHERE board_id = $1 ORDER BY position LIMIT 1)
           )
         FOR UPDATE`,
        [request.params.boardId, parsed.value.columnId],
      );
      if (!columnResult.rows[0]) {
        await recordDenied(pool, request.auth.userId);
        await client.query("ROLLBACK");
        transactionStarted = false;
        return response.status(404).json({ message: "Columna no encontrada" });
      }

      const positionResult = await client.query(
        "SELECT COALESCE(MAX(position), -1) + 1 AS position FROM kanba.tasks WHERE column_id = $1",
        [columnResult.rows[0].id],
      );
      const taskResult = await client.query(
        `INSERT INTO kanba.tasks (column_id, title, description, priority, due_date, position)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, title, description, priority,
                   to_char(due_date, 'YYYY-MM-DD') AS "dueDate",
                   position, created_at AS "createdAt"`,
        [
          columnResult.rows[0].id,
          parsed.value.title,
          parsed.value.description,
          parsed.value.priority,
          parsed.value.dueDate,
          positionResult.rows[0].position,
        ],
      );
      await client.query("COMMIT");
      transactionStarted = false;
      return response.status(201).json({ task: taskResult.rows[0] });
    } catch (error) {
      if (transactionStarted) await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
  });

  return router;
}
