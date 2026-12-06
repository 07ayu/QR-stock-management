import {
    Injectable,
    NotFoundException,
    ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from './category.entity.js';
import { Product } from '../products/product.entity.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

@Injectable()
export class CategoriesService {
    constructor(
        @InjectRepository(Category)
        private readonly categoryRepository: Repository<Category>,
        @InjectRepository(Product)
        private readonly productRepository: Repository<Product>,
    ) {}

    async create(dto: CreateCategoryDto): Promise<Category> {
        const trimmedName = dto.name.trim();
        const existing = await this.categoryRepository
            .createQueryBuilder('c')
            .where('LOWER(c.name) = LOWER(:name)', { name: trimmedName })
            .getOne();

        if (existing) {
            throw new ConflictException(`Category with name "${trimmedName}" already exists`);
        }

        const category = this.categoryRepository.create({
            name: trimmedName,
            description: dto.description?.trim() || null,
            isActive: true,
        });

        return this.categoryRepository.save(category);
    }

    async findAll(includeInactive = false): Promise<Category[]> {
        const query = this.categoryRepository.createQueryBuilder('c');
        if (!includeInactive) {
            query.where('c.isActive = :active', { active: true });
        }
        query.orderBy('c.name', 'ASC');
        return query.getMany();
    }

    async findOne(id: string): Promise<Category> {
        const category = await this.categoryRepository.findOne({ where: { id } });
        if (!category) {
            throw new NotFoundException(`Category with ID "${id}" not found`);
        }
        return category;
    }

    async update(id: string, dto: UpdateCategoryDto): Promise<Category> {
        const category = await this.findOne(id);

        if (dto.name !== undefined) {
            const trimmedName = dto.name.trim();
            if (trimmedName.toLowerCase() !== category.name.toLowerCase()) {
                const existing = await this.categoryRepository
                    .createQueryBuilder('c')
                    .where('LOWER(c.name) = LOWER(:name) AND c.id != :id', {
                        name: trimmedName,
                        id,
                    })
                    .getOne();

                if (existing) {
                    throw new ConflictException(`Category with name "${trimmedName}" already exists`);
                }
            }
            category.name = trimmedName;
        }

        if (dto.description !== undefined) {
            category.description = dto.description ? dto.description.trim() : null;
        }

        if (dto.isActive !== undefined) {
            category.isActive = dto.isActive;
        }

        return this.categoryRepository.save(category);
    }

    async deactivate(id: string): Promise<Category> {
        const category = await this.findOne(id);
        category.isActive = false;
        return this.categoryRepository.save(category);
    }

    async remove(id: string): Promise<void> {
        const category = await this.findOne(id);

        const productCount = await this.productRepository.count({
            where: { category: { id: category.id } },
        });

        if (productCount > 0) {
            throw new ConflictException(
                `Cannot delete category "${category.name}" because it has ${productCount} associated product(s). Deactivate it instead.`,
            );
        }

        await this.categoryRepository.remove(category);
    }
}
