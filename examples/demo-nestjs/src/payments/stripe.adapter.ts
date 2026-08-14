import { Injectable } from '@nestjs/common';

@Injectable()
export class StripeAdapter {
  charge(amount: number): string {
    return `pi_demo_${String(amount)}`;
  }
}
