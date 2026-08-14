import { Body, Controller, Post } from '@nestjs/common';
import { CheckoutService } from './checkout.service.js';

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Post()
  checkout(@Body() body: { customerId: string; sku: string; total: number }): { orderId: string } {
    return { orderId: this.checkoutService.checkout(body.customerId, body.sku, body.total) };
  }
}
