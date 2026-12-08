import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { BillingController } from "./billing.controller";
import { BillingService } from "./billing.service";
import { createStripe, STRIPE } from "./stripe.provider";

@Module({
  imports: [AuthModule],
  controllers: [BillingController],
  providers: [BillingService, { provide: STRIPE, useFactory: () => createStripe() }],
})
export class BillingModule {}
