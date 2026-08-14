import { Injectable } from '@nestjs/common';
import { OrdersService } from '../orders/orders.service.js';

@Injectable()
export class CheckoutService {
  constructor(private readonly orders: OrdersService) {}

  checkout(customerId: string, sku: string, total: number): string {
    return this.orders.place(customerId, sku, total);
  }
}
