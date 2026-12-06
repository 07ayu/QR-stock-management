import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from './category.entity.js';
import { Product } from '../products/product.entity.js';
import { CategoriesService } from './categories.service.js';
import { CategoriesController } from './categories.controller.js';

@Module({
    imports: [TypeOrmModule.forFeature([Category, Product])],
    controllers: [CategoriesController],
    providers: [CategoriesService],
    exports: [CategoriesService, TypeOrmModule],
})
export class CategoriesModule {}
