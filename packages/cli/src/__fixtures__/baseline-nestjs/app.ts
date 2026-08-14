declare function Module(metadata: unknown): ClassDecorator;
declare function Controller(path?: string): ClassDecorator;
declare function Injectable(): ClassDecorator;

@Injectable()
class OrderRepository {}

@Injectable()
class OrdersService {
  constructor(private readonly orders: OrderRepository) {
    void this.orders;
  }
}

@Controller('orders')
class OrdersController {
  constructor(private readonly orders: OrdersService) {
    void this.orders;
  }
}

@Module({ controllers: [OrdersController], providers: [OrdersService, OrderRepository] })
class OrdersModule {}
