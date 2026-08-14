import { Injectable } from '@nestjs/common';
import { StripeAdapter } from './stripe.adapter.js';

@Injectable()
export class PaymentsService {
  constructor(private readonly stripe: StripeAdapter) {}

  charge(amount: number): string {
    return this.stripe.charge(amount);
  }

  find(id: string): { id: string; status: string } {
    return { id, status: 'captured' };
  }
}
