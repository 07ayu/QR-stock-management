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

    @Index({ unique: true })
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