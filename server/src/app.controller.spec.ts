import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: AppService,
          useValue: {
            getHello: () => 'Hello World!',
            getHealth: async () => ({
              status: 'ok',
              timestamp: new Date().toISOString(),
              uptime: 10,
              database: { status: 'up', responseTimeMs: 1 },
            }),
          },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });

    it('should return health status', async () => {
      const health = await appController.getHealth();
      expect(health.status).toBe('ok');
      expect(health.database.status).toBe('up');
    });
  });
});
