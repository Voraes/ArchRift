import { Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { CheckoutModule } from './checkout/checkout.module.js';
import { CustomersModule } from './customers/customers.module.js';
import { InventoryModule } from './inventory/inventory.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { PaymentsModule } from './payments/payments.module.js';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    CustomersModule,
    InventoryModule,
    PaymentsModule,
    OrdersModule,
    CheckoutModule,
    NotificationsModule,
  ],
})
export class AppModule {}
