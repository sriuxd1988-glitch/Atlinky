import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { LinksModule } from "../links/links.module";
import { AdminController, ReportsController } from "./admin.controller";
import { AdminService } from "./admin.service";
import { AdminGuard } from "./admin.guard";
import { AuditService } from "./audit.service";

@Module({
  imports: [AuthModule, LinksModule],
  controllers: [AdminController, ReportsController],
  providers: [AdminService, AdminGuard, AuditService],
})
export class AdminModule {}
