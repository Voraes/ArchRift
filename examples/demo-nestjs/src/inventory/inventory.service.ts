import { Injectable } from '@nestjs/common';

@Injectable()
export class InventoryService {
  availability(sku: string): { sku: string; available: number } {
    return { sku, available: 24 };
  }

  reserve(_sku: string, _quantity: number): boolean {
    void _sku;
    void _quantity;
    return true;
  }
}
