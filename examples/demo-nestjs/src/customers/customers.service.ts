import { Injectable } from '@nestjs/common';

@Injectable()
export class CustomersService {
  find(id: string): { id: string; active: boolean } {
    return { id, active: true };
  }
}
