import { Controller, Get, Param } from '@nestjs/common';
import { PaymentsService } from './payments.service.js';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get(':id')
  find(@Param('id') id: string): { id: string; status: string } {
    return this.payments.find(id);
  }
}
