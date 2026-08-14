import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CustomersService } from '../customers/customers.service.js';
import { InventoryService } from '../inventory/inventory.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { OrderRepository } from './orders.repository.js';

@Injectable()
export class OrdersService {
  constructor(
    private readonly customers: CustomersService,
    private readonly inventory: InventoryService,
    private readonly payments: PaymentsService,
    private readonly orders: OrderRepository,
    private readonly events: EventEmitter2,
  ) {}

  place(customerId: string, sku: string, total: number): string {
    const customer = this.customers.find(customerId);
    if (!customer.active || !this.inventory.reserve(sku, 1)) throw new Error('Order unavailable');
    const paymentId = this.payments.charge(total);
    const orderId = `order_${paymentId}`;
    this.orders.save({ id: orderId, total });
    this.events.emit('order.created', { orderId, customerId });
    return orderId;
  }
}
