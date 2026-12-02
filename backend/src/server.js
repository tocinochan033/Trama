import app from "./app.js";
import { pool } from "./services/database.js";

const port = Number(process.env.PORT ?? 3001);
const server = app.listen(port, () => {
  console.log(`Backend escuchando en el puerto ${port}`);
});

const shutdown = async () => {
  server.close(async () => {
    await pool?.end();
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
