import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RedirectController } from "../redirect/redirect.controller";
import { AnalyticsService } from "./analytics.service";
import { ClicksService } from "./clicks.service";
import { LinkCache } from "./link-cache.service";
import { LinksController } from "./links.controller";
import { LinksService } from "./links.service";

@Module({
  imports: [AuthModule],
  controllers: [LinksController, RedirectController],
  providers: [LinksService, LinkCache, ClicksService, AnalyticsService],
  exports: [LinksService, LinkCache],
})
export class LinksModule {}
