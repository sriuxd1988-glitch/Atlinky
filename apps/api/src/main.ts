import "reflect-metadata";
import { createApp } from "./app.factory";

async function bootstrap() {
  const app = await createApp();
  const port = Number(process.env.API_PORT ?? 4000);
  await app.listen(port);
  console.log(`Atlinky API listening on http://localhost:${port}`);
}

if (require.main === module) {
  bootstrap();
}
