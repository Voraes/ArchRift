import { Controller, Get, Param } from '@nestjs/common';
import { CustomersService } from './customers.service.js';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get(':id')
  find(@Param('id') id: string): { id: string; active: boolean } {
    return this.customers.find(id);
  }
}
