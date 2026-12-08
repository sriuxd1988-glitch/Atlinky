import { NestFactory } from "@nestjs/core";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { AppModule } from "./app.module";

// TRUST_PROXY is the number of reverse proxies in front of the API (Coolify/Traefik = 1).
// It makes req.ip the real client address for rate limiting. Leave unset for direct access.
export function trustProxyHops(raw = process.env.TRUST_PROXY): number {
  const hops = Number(raw ?? 0);
  return Number.isInteger(hops) && hops >= 0 ? hops : 0;
}

export async function createApp() {
  const app = await NestFactory.create(AppModule, {
    logger: ["log", "warn", "error"],
    // Stripe signs the exact raw body, so the webhook needs it unparsed.
    rawBody: true,
  });
  const http = app.getHttpAdapter().getInstance();
  http.set("trust proxy", trustProxyHops());
  app.use(helmet());
  app.use(cookieParser());
  return app;
}
