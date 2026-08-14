import { Body, Controller, Post } from '@nestjs/common';
import { OrdersService } from './orders.service.js';

interface CreateOrderBody {
  customerId: string;
  sku: string;
  total: number;
}

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  create(@Body() input: CreateOrderBody): { id: string } {
    return { id: this.orders.place(input.customerId, input.sku, input.total) };
  }
}
