declare function Module(metadata: unknown): ClassDecorator;
declare function Controller(path?: string): ClassDecorator;
declare function Injectable(): ClassDecorator;
declare function Get(path?: string): MethodDecorator;
declare function OnEvent(event: string): MethodDecorator;

@Injectable()
class SharedService {}

@Module({ providers: [SharedService], exports: [SharedService] })
class SharedModule {}

@Injectable()
class DataRepository {}

@Injectable()
class AppService {
  constructor(
    private readonly shared: SharedService,
    private readonly repository: DataRepository,
  ) {}

  run(): void {
    void this.shared;
    void this.repository;
    ({ emit: (_name: string): void => undefined }).emit('app.completed');
  }
}

@Injectable()
class ListenerService {
  @OnEvent('app.completed')
  handle(): void {}
}

@Controller('items')
class AppController {
  constructor(private readonly service: AppService) {}

  @Get(':id')
  find(): void {
    this.service.run();
  }
}

@Module({
  imports: [SharedModule],
  controllers: [AppController],
  providers: [AppService, DataRepository, ListenerService],
  exports: [AppService],
})
class AppModule {}
