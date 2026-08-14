declare function Module(metadata: unknown): ClassDecorator;
declare function Controller(path?: string): ClassDecorator;
declare function Injectable(): ClassDecorator;

@Injectable()
class OrderRepository {}

@Controller('orders')
class OrdersController {
  constructor(private readonly orders: OrderRepository) {
    void this.orders;
  }
}

@Module({ controllers: [OrdersController], providers: [OrderRepository] })
class OrdersModule {}
