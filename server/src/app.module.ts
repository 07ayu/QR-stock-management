import { Module, NestModule, MiddlewareConsumer, OnApplicationBootstrap } from '@nestjs/common';
import { APP_GUARD, APP_FILTER } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { dataSourceOptions } from './data-source.js';
import { UsersModule } from './users/users.module.js';
import { UsersService } from './users/users.service.js';
import { AuthModule } from './auth/auth.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { LocationsService } from './locations/locations.service.js';
import { ProductsModule } from './products/products.module.js';
import { InventoryModule } from './inventory/inventory.module.js';
import { SalesModule } from './sales/sales.module.js';
import { InvoicesModule } from './invoices/invoices.module.js';
import { AnalyticsModule } from './analytics/analytics.module.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { CorrelationIdMiddleware } from './common/middleware/correlation-id.middleware.js';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: Number(process.env.THROTTLE_TTL || 60000),
        limit: Number(process.env.THROTTLE_LIMIT || 120),
      },
    ]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...dataSourceOptions,
        migrations: [],
        host: config.get<string>('DB_HOST') || dataSourceOptions.host,
        port: config.get<number>('DB_PORT') || dataSourceOptions.port,
        username: config.get<string>('DB_USERNAME') || dataSourceOptions.username,
        password: config.get<string>('DB_PASSWORD') || dataSourceOptions.password,
        database: config.get<string>('DB_DATABASE') || dataSourceOptions.database,
        extra: {
          ...dataSourceOptions.extra,
          max: config.get<number>('DB_POOL_MAX')
            ? Number(config.get<number>('DB_POOL_MAX'))
            : dataSourceOptions.extra.max,
          min: config.get<number>('DB_POOL_MIN')
            ? Number(config.get<number>('DB_POOL_MIN'))
            : dataSourceOptions.extra.min,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 5000,
        },
        ...(config.get<string>('DB_SSL') === 'true' || process.env.DB_SSL === 'true'
          ? { ssl: { rejectUnauthorized: false } }
          : {}),
      }),
    }),
    UsersModule,
    AuthModule,
    CategoriesModule,
    LocationsModule,
    ProductsModule,
    InventoryModule,
    SalesModule,
    InvoicesModule,
    AnalyticsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule, OnApplicationBootstrap {
  constructor(
    private readonly usersService: UsersService,
    private readonly locationsService: LocationsService,
  ) {}

  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationIdMiddleware).forRoutes('*');
  }

  async onApplicationBootstrap() {
    await this.usersService.seedInitialOwner();
    await this.locationsService.seedInitialLocations();
  }
}
