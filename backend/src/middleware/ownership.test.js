import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import express from "express";
import { requireBoardOwnership } from "./ownership.js";

async function getBoard(boardId, userId, dataQueryResult) {
  const queries = [];
  const pool = {
    async query(sql, values) {
      queries.push({ sql, values });
      if (sql.includes("security_events")) return { rowCount: 1 };
      return dataQueryResult;
    },
  };
  const app = express();
  app.use((request, _response, next) => {
    request.auth = { userId };
    next();
  });
  app.get(
    "/boards/:boardId",
    requireBoardOwnership(pool, { includeBoard: true }),
    (request, response) => response.json({ board: request.board }),
  );
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/boards/${boardId}`);
    return { status: response.status, body: await response.json(), queries };
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test("board ownership check loads board content in one query and scopes by user", async () => {
  const boardId = randomUUID();
  const userId = randomUUID();
  const result = await getBoard(boardId, userId, {
    rows: [{ id: boardId, name: "Personal", columns: [], boards: [] }],
  });

  assert.equal(result.status, 200);
  assert.equal(result.queries.length, 1);
  assert.match(result.queries[0].sql, /b\.id = \$1 AND b\.user_id = \$2/);
  assert.deepEqual(result.queries[0].values, [boardId, userId]);
});

test("board owned by another user returns 404 and records denied access", async () => {
  const result = await getBoard(randomUUID(), randomUUID(), { rows: [] });

  assert.equal(result.status, 404);
  assert.deepEqual(result.body, { message: "Tablero no encontrado" });
  assert.equal(result.queries.length, 2);
  assert.match(result.queries[1].sql, /kanba\.security_events/);
});
