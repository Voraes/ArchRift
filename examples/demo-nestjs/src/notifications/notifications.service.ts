import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

@Injectable()
export class NotificationsService {
  @OnEvent('order.created')
  sendOrderConfirmation(event: { orderId: string; customerId: string }): void {
    void event;
  }
}
