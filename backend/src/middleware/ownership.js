import { recordDenied } from "./authenticate.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const boardWithTasksQuery = `
  SELECT
    b.id,
    b.name,
    b.description,
    b.created_at AS "createdAt",
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', c.id,
          'name', c.name,
          'position', c.position,
          'tasks', COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', t.id,
                'title', t.title,
                'description', t.description,
                'priority', t.priority,
                'dueDate', t.due_date,
                'position', t.position,
                'createdAt', t.created_at
              ) ORDER BY t.position
            )
            FROM kanba.tasks t
            WHERE t.column_id = c.id
          ), '[]'::jsonb)
        ) ORDER BY c.position
      )
      FROM kanba.columns c
      WHERE c.board_id = b.id
    ), '[]'::jsonb) AS columns,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', navigation_board.id,
          'name', navigation_board.name,
          'description', navigation_board.description
        ) ORDER BY navigation_board.created_at DESC
      )
      FROM kanba.boards navigation_board
      WHERE navigation_board.user_id = b.user_id
    ), '[]'::jsonb) AS boards
  FROM kanba.boards b
  WHERE b.id = $1 AND b.user_id = $2
`;

function notFound(response, message) {
  return response.status(404).json({ message });
}

export function requireBoardOwnership(pool, { includeBoard = false } = {}) {
  return async (request, response, next) => {
    const boardId = request.params.boardId;
    if (!uuidPattern.test(boardId ?? "")) {
      await recordDenied(pool, request.auth.userId);
      return notFound(response, "Tablero no encontrado");
    }
    if (!pool) {
      return response.status(503).json({ message: "Servicio no disponible" });
    }

    try {
      const query = includeBoard
        ? boardWithTasksQuery
        : "SELECT id FROM kanba.boards WHERE id = $1 AND user_id = $2";
      const result = await pool.query(query, [boardId, request.auth.userId]);
      if (!result.rows[0]) {
        await recordDenied(pool, request.auth.userId);
        return notFound(response, "Tablero no encontrado");
      }
      request.board = result.rows[0];
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

async function requireOwnedResource(pool, request, response, next, resource) {
  const resourceId = request.params[resource.parameter];
  if (!uuidPattern.test(resourceId ?? "")) {
    await recordDenied(pool, request.auth.userId);
    return notFound(response, resource.notFoundMessage);
  }
  if (!pool) {
    return response.status(503).json({ message: "Servicio no disponible" });
  }

  try {
    const result = await pool.query(resource.query, [resourceId, request.auth.userId]);
    if (!result.rows[0]) {
      await recordDenied(pool, request.auth.userId);
      return notFound(response, resource.notFoundMessage);
    }
    request[resource.requestProperty] = result.rows[0];
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireColumnOwnership(pool) {
  return (request, response, next) =>
    requireOwnedResource(pool, request, response, next, {
      parameter: "columnId",
      notFoundMessage: "Columna no encontrada",
      requestProperty: "column",
      query: `
        SELECT c.id, c.board_id
        FROM kanba.columns c
        JOIN kanba.boards b ON b.id = c.board_id
        WHERE c.id = $1 AND b.user_id = $2
      `,
    });
}

export function requireTaskOwnership(pool) {
  return (request, response, next) =>
    requireOwnedResource(pool, request, response, next, {
      parameter: "taskId",
      notFoundMessage: "Tarea no encontrada",
      requestProperty: "task",
      query: `
        SELECT t.id, t.column_id, c.board_id
        FROM kanba.tasks t
        JOIN kanba.columns c ON c.id = t.column_id
        JOIN kanba.boards b ON b.id = c.board_id
        WHERE t.id = $1 AND b.user_id = $2
      `,
    });
}
