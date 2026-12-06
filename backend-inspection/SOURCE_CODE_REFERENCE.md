# Source Code Reference

> Complete source of all existing non-generated files in `server/src/`.
> No secrets are included. Generated files (`dist/`, `tsconfig.build.tsbuildinfo`) are excluded.
> Files are organized by relative path from the `server/` directory.

---

## `src/main.ts`

```typescript
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  app.setGlobalPrefix('api')


  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true
    })
  )

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Stock management api')
    .setDescription('API documentation for stock management PWA')
    .setVersion("1.0")
    .addBearerAuth()
    .build()

  const document = SwaggerModule.createDocument(app, swaggerConfig)

  SwaggerModule.setup("api/docs", app, document)

  app.enableCors({
    origin: process.env.CLIENT_URl || "http://localhost:5173",  // BUG: CLIENT_URl should be CLIENT_URL
    Credential: true,  // BUG: should be 'credentials' (lowercase c)
  })

  const port = process.env.PORT ?? 3000


  await app.listen(port);

  console.log(`Server running at http://localhost:${port}/api`);
}
await bootstrap();
```

**Bugs noted (not modified):**
- Line 34: `CLIENT_URl` typo — should be `CLIENT_URL`
- Line 35: `Credential` typo — should be `credentials`

---

## `src/app.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Location } from './locations/location.entity.js';
import { User } from './users/user.entity.js';
import { Category } from './categories/category.entity.js';
import { Product } from './products/product.entity.js';
import { InventoryItem } from './inventory/inventory-item.entity.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [

    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('DB_HOST'),
        port: config.get<number>('DB_PORT'),
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_NAME'),  // BUG: .env key is DB_DATABASE
        entities: [
          User,
          Location,
          Category,
          Product,
          InventoryItem,
        ],
        autoLoadEntities: true,
        synchronize: false,
      })
    }),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com
    // ObserveModule.forRoot({
    //   appKey: 'YOUR_APP_KEY',
    //   appSecret: 'YOUR_APP_SECRET',
    //   serviceId: 'server',
    // }),


  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
```

**Bug noted (not modified):**
- Line 30: `config.get<string>('DB_NAME')` — env file defines `DB_DATABASE`, not `DB_NAME`. Connection will fail.

---

## `src/app.controller.ts`

```typescript
import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
```

---

## `src/app.service.ts`

```typescript
import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello World!';
  }
}
```

---

## `src/app.controller.spec.ts`

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });
});
```

---

## `src/common/enums.ts`

```typescript
export enum UserRole {
    OWNER = 'OWNER',
    SALES_PERSON = 'SALES_PERSON',
}

export enum LocationType {
    STORE = 'STORE',
    GODOWN = 'GODOWN',
}

export enum InventoryItemStatus {
    AVAILABLE = 'AVAILABLE',
    SOLD = 'SOLD',
    DAMAGED = 'DAMAGED',
    RETURNED = 'RETURNED',
}
```

---

## `src/users/user.entity.ts`

```typescript
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

import { UserRole } from '../common/enums.js';

@Entity('users')
export class User {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({ type: 'varchar', length: 255 })
    email: string;

    @Column({
        name: 'password_hash',
        type: 'varchar',
        length: 255,
        select: false,
    })
    passwordHash: string;

    @Column({
        type: 'enum',
        enum: UserRole,
        default: UserRole.SALES_PERSON,
    })
    role: UserRole;

    @Column({
        name: 'full_name',
        type: 'varchar',
        length: 150,
    })
    fullName: string;

    @Column({
        name: 'is_active',
        type: 'boolean',
        default: true,
    })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
```

---

## `src/categories/category.entity.ts`

```typescript
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

@Entity('categories')
export class Category {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({
        type: 'varchar',
        length: 100,
    })
    name: string;

    @Column({
        type: 'text',
        nullable: true,
    })
    description: string | null;

    @Column({
        name: 'is_active',
        type: 'boolean',
        default: true,
    })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
```

---

## `src/products/product.entity.ts`

```typescript
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';

import { Category } from '../categories/category.entity.js';

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({
    type: 'varchar',
    length: 80,
  })
  sku: string;

  @Column({
    type: 'varchar',
    length: 200,
  })
  name: string;

  @Column({
    type: 'text',
    nullable: true,
  })
  description: string | null;

  @ManyToOne(() => Category, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @Column({
    name: 'default_selling_price',
    type: 'numeric',
    precision: 12,
    scale: 2,
  })
  defaultSellingPrice: string;

  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
  })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
```

---

## `src/locations/location.entity.ts`

```typescript
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

import { LocationType } from '../common/enums.js';

@Entity('locations')
export class Location {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index({ unique: true })
    @Column({
        type: 'varchar',
        length: 50,
    })
    code: string;

    @Column({
        type: 'varchar',
        length: 150,
    })
    name: string;

    @Column({
        type: 'enum',
        enum: LocationType,
    })
    type: LocationType;

    @Column({
        type: 'text',
        nullable: true,
    })
    address: string | null;

    @Column({
        name: 'is_active',
        type: 'boolean',
        default: true,
    })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
```

---

## `src/inventory/inventory-item.entity.ts`

```typescript
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
    JoinColumn,
    Index,
} from 'typeorm';

import { Product } from '../products/product.entity.js';
import { Location } from '../locations/location.entity.js';
import { InventoryItemStatus } from '../common/enums.js';

@Entity('inventory_items')
export class InventoryItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    // Unique human-readable ID printed on QR sticker.
    @Index({ unique: true })
    @Column({
        name: 'item_code',
        type: 'varchar',
        length: 80,
    })
    itemCode: string;

    // Product reference.
    @ManyToOne(() => Product, {
        nullable: false,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'product_id' })
    product: Product;

    // Current physical location.
    @ManyToOne(() => Location, {
        nullable: true,
        onDelete: 'RESTRICT',
    })
    @JoinColumn({ name: 'location_id' })
    location: Location | null;

    // Historical purchase cost for this individual unit.
    @Column({
        name: 'purchase_cost',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    purchaseCost: string;

    // Default selling price when this item was received.
    @Column({
        name: 'selling_price_at_receipt',
        type: 'numeric',
        precision: 12,
        scale: 2,
    })
    sellingPriceAtReceipt: string;

    // Current item status.
    @Column({
        type: 'enum',
        enum: InventoryItemStatus,
        default: InventoryItemStatus.AVAILABLE,
    })
    status: InventoryItemStatus;

    @Column({
        name: 'received_at',
        type: 'timestamptz',
        default: () => 'CURRENT_TIMESTAMP',
    })
    receivedAt: Date;

    @CreateDateColumn({
        name: 'created_at',
        type: 'timestamptz',
    })
    createdAt: Date;

    @UpdateDateColumn({
        name: 'updated_at',
        type: 'timestamptz',
    })
    updatedAt: Date;
}
```

---

## `test/app.e2e-spec.ts`

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  afterEach(async () => {
    await app.close();
  });
});
```

---

## Configuration Files Reference

### `package.json` (abridged — no secrets)

```json
{
  "name": "server",
  "version": "0.0.1",
  "type": "module",
  "dependencies": {
    "@nestjs/common": "^12.0.1",
    "@nestjs/config": "^12.0.1",
    "@nestjs/core": "^12.0.1",
    "@nestjs/observe": "^0.1.8",
    "@nestjs/platform-express": "^12.0.1",
    "@nestjs/swagger": "^12.1.2",
    "@nestjs/typeorm": "^12.0.2",
    "class-transformer": "^0.5.1",
    "class-validator": "^0.15.1",
    "pg": "^8.23.1",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1",
    "typeorm": "^1.1.2"
  },
  "devDependencies": {
    "@nestjs/cli": "^12.0.0",
    "@nestjs/schematics": "^12.0.0",
    "@nestjs/testing": "^12.0.1",
    "@types/express": "^5.0.0",
    "@types/node": "^24.0.0",
    "@types/supertest": "^7.0.0",
    "@vitest/coverage-v8": "^4.1.2",
    "oxlint": "^1.58.0",
    "prettier": "^3.4.2",
    "supertest": "^7.0.0",
    "ts-node": "^10.9.2",
    "tsconfig-paths": "^4.2.0",
    "typescript": "^6.0.2",
    "vite-tsconfig-paths": "^5.1.4",
    "vitest": "^4.1.2"
  }
}
```

### `tsconfig.json`

```json
{
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "resolvePackageJsonExports": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "target": "ES2023",
    "sourceMap": true,
    "outDir": "./dist",
    "incremental": true,
    "skipLibCheck": true,
    "strict": true,
    "strictPropertyInitialization": false,
    "types": ["vitest/globals", "node"]
  }
}
```

### `nest-cli.json`

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true
  }
}
```

### `.env` — Configured Variable Names (values redacted)

```
NODE_ENV=<redacted>
PORT=<redacted>

CLIENT_URL=<redacted>

DB_HOST=<redacted>
DB_PORT=<redacted>
DB_USERNAME=<redacted>
DB_PASSWORD=<redacted>
DB_DATABASE=<redacted>
```

> ⚠️ Note: `AppModule` reads `DB_NAME` but `.env` defines `DB_DATABASE`. This is a bug. Also, `main.ts` reads `CLIENT_URl` (lowercase l) but `.env` defines `CLIENT_URL`. Both are confirmed typos.
