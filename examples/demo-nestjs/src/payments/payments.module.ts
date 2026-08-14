import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { StripeAdapter } from './stripe.adapter.js';

@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService, StripeAdapter],
  exports: [PaymentsService],
})
export class PaymentsModule {}
