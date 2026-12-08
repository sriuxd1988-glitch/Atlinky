import { Controller, Get, Module } from "@nestjs/common";
import { APP_NAME, type HealthStatus } from "@atlinky/shared";
import { DbModule } from "./db/db.module";
import { MailModule } from "./mail/mail.module";
import { AuthModule } from "./auth/auth.module";
import { LinksModule } from "./links/links.module";
import { RedisModule } from "./redis/redis.module";
import { BillingModule } from "./billing/billing.module";
import { AdminModule } from "./admin/admin.module";

@Controller()
class HealthController {
  @Get("health")
  health(): HealthStatus {
    return { status: "ok", service: `${APP_NAME} API`, time: new Date().toISOString() };
  }
}

@Module({
  imports: [DbModule, RedisModule, MailModule, AuthModule, LinksModule, BillingModule, AdminModule],
  controllers: [HealthController],
})
export class AppModule {}
