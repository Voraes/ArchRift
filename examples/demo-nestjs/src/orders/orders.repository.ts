import { Injectable } from '@nestjs/common';

@Injectable()
export class OrderRepository {
  save(order: { id: string; total: number }): void {
    void order;
  }
}
