import 'dotenv/config';
import { DataSource } from 'typeorm';
import { User } from './users/user.entity.js';
import { Location } from './locations/location.entity.js';
import { Category } from './categories/category.entity.js';
import { Product } from './products/product.entity.js';
import { InventoryItem } from './inventory/inventory-item.entity.js';
import { ReceivingRecord } from './inventory/receiving-record.entity.js';
import { StockTransfer } from './inventory/stock-transfer.entity.js';
import { SaleItem } from './sales/sale-item.entity.js';
import { Sale } from './sales/sale.entity.js';
import { Invoice } from './invoices/invoice.entity.js';

export const entities = [
  User,
  Location,
  Category,
  Product,
  InventoryItem,
  ReceivingRecord,
  StockTransfer,
  Sale,
  SaleItem,
  Invoice,
];

const isDist =
  import.meta.url.includes('/dist/') || import.meta.url.includes('\\dist\\');

export const dataSourceOptions = {
  type: 'postgres' as const,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  entities,
  migrations: isDist ? ['dist/migrations/*.js'] : ['src/migrations/*.ts'],
  synchronize: false,
  extra: {
    max: process.env.DB_POOL_MAX ? Number(process.env.DB_POOL_MAX) : 20,
    min: process.env.DB_POOL_MIN ? Number(process.env.DB_POOL_MIN) : 2,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  },
  ...(process.env.DB_SSL === 'true'
    ? { ssl: { rejectUnauthorized: false } }
    : {}),
};

const dataSource = new DataSource(dataSourceOptions);

export default dataSource;
