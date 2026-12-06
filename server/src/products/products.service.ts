import {
    Injectable,
    NotFoundException,
    ConflictException,
    BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './product.entity.js';
import { Category } from '../categories/category.entity.js';
import { InventoryItem } from '../inventory/inventory-item.entity.js';
import { ReceivingRecord } from '../inventory/receiving-record.entity.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductQueryDto } from './dto/product-query.dto.js';

@Injectable()
export class ProductsService {
    constructor(
        @InjectRepository(Product)
        private readonly productRepository: Repository<Product>,
        @InjectRepository(Category)
        private readonly categoryRepository: Repository<Category>,
        @InjectRepository(InventoryItem)
        private readonly inventoryRepository: Repository<InventoryItem>,
        @InjectRepository(ReceivingRecord)
        private readonly receivingRepository: Repository<ReceivingRecord>,
    ) {}

    async create(dto: CreateProductDto): Promise<Product> {
        const skuUpper = dto.sku.trim().toUpperCase();

        const existing = await this.productRepository
            .createQueryBuilder('p')
            .where('UPPER(p.sku) = UPPER(:sku)', { sku: skuUpper })
            .getOne();

        if (existing) {
            throw new ConflictException(`Product with SKU "${skuUpper}" already exists`);
        }

        const category = await this.categoryRepository.findOne({
            where: { id: dto.categoryId },
        });

        if (!category) {
            throw new NotFoundException(`Category with ID "${dto.categoryId}" not found`);
        }

        if (!category.isActive) {
            throw new BadRequestException(
                `Cannot assign inactive category "${category.name}" to product`,
            );
        }

        const product = this.productRepository.create({
            sku: skuUpper,
            name: dto.name.trim(),
            size: dto.size?.trim() || null,
            color: dto.color?.trim() || null,
            description: dto.description?.trim() || null,
            category,
            defaultSellingPrice: Number(dto.defaultSellingPrice).toFixed(2),
            isActive: true,
        });

        return this.productRepository.save(product);
    }

    async findAll(query?: ProductQueryDto): Promise<Product[]> {
        const qb = this.productRepository
            .createQueryBuilder('p')
            .leftJoinAndSelect('p.category', 'category');

        if (query?.search) {
            const searchTerm = `%${query.search.trim().toLowerCase()}%`;
            qb.andWhere(
                '(LOWER(p.name) LIKE :searchTerm OR LOWER(p.sku) LIKE :searchTerm)',
                { searchTerm },
            );
        }

        if (query?.categoryId) {
            qb.andWhere('category.id = :categoryId', { categoryId: query.categoryId });
        }

        if (query?.isActive !== undefined) {
            qb.andWhere('p.isActive = :isActive', { isActive: query.isActive });
        }

        qb.orderBy('p.name', 'ASC');

        return qb.getMany();
    }

    async findOne(id: string): Promise<Product> {
        const product = await this.productRepository.findOne({
            where: { id },
            relations: { category: true },
        });

        if (!product) {
            throw new NotFoundException(`Product with ID "${id}" not found`);
        }

        return product;
    }

    async findBySku(sku: string): Promise<Product | null> {
        return this.productRepository.findOne({
            where: { sku: sku.trim().toUpperCase() },
            relations: { category: true },
        });
    }

    async update(id: string, dto: UpdateProductDto): Promise<Product> {
        const product = await this.findOne(id);

        if (dto.sku !== undefined) {
            const skuUpper = dto.sku.trim().toUpperCase();
            if (skuUpper !== product.sku) {
                const existing = await this.productRepository
                    .createQueryBuilder('p')
                    .where('UPPER(p.sku) = UPPER(:sku) AND p.id != :id', {
                        sku: skuUpper,
                        id,
                    })
                    .getOne();

                if (existing) {
                    throw new ConflictException(`Product with SKU "${skuUpper}" already exists`);
                }
                product.sku = skuUpper;
            }
        }

        if (dto.categoryId !== undefined) {
            const category = await this.categoryRepository.findOne({
                where: { id: dto.categoryId },
            });
            if (!category) {
                throw new NotFoundException(`Category with ID "${dto.categoryId}" not found`);
            }
            if (!category.isActive) {
                throw new BadRequestException(
                    `Cannot assign inactive category "${category.name}" to product`,
                );
            }
            product.category = category;
        }

        if (dto.name !== undefined) {
            product.name = dto.name.trim();
        }

        if (dto.size !== undefined) {
            product.size = dto.size ? dto.size.trim() : null;
        }

        if (dto.color !== undefined) {
            product.color = dto.color ? dto.color.trim() : null;
        }

        if (dto.description !== undefined) {
            product.description = dto.description ? dto.description.trim() : null;
        }

        if (dto.defaultSellingPrice !== undefined) {
            product.defaultSellingPrice = Number(dto.defaultSellingPrice).toFixed(2);
        }

        if (dto.isActive !== undefined) {
            product.isActive = dto.isActive;
        }

        return this.productRepository.save(product);
    }

    async deactivate(id: string): Promise<Product> {
        const product = await this.findOne(id);
        product.isActive = false;
        return this.productRepository.save(product);
    }

    async remove(id: string): Promise<void> {
        const product = await this.findOne(id);

        const inventoryCount = await this.inventoryRepository.count({
            where: { product: { id: product.id } },
        });

        if (inventoryCount > 0) {
            throw new ConflictException(
                `Cannot delete product "${product.sku}" because it has ${inventoryCount} inventory item(s) associated with it. Deactivate the product instead.`,
            );
        }

        const receivingCount = await this.receivingRepository.count({
            where: { product: { id: product.id } },
        });

        if (receivingCount > 0) {
            throw new ConflictException(
                `Cannot delete product "${product.sku}" because it has ${receivingCount} historical receiving record(s). Deactivate the product instead.`,
            );
        }

        await this.productRepository.remove(product);
    }
}
