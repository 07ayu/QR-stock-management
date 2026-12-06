import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    NotFoundException,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
} from '@nestjs/swagger';
import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { UserRole } from '../common/enums.js';
import type { User } from './user.entity.js';

@ApiTags('users')
@ApiBearerAuth('JWT-auth')
@Roles(UserRole.OWNER)
@Controller('users')
export class UsersController {
    constructor(private readonly usersService: UsersService) {}

    @Post()
    @ApiOperation({ summary: 'Create a new user (OWNER only; no public registration)' })
    @ApiResponse({ status: 201, description: 'User created successfully' })
    @ApiResponse({ status: 409, description: 'Email already exists' })
    async create(@Body() dto: CreateUserDto) {
        return this.usersService.create(dto);
    }

    @Get()
    @ApiOperation({ summary: 'List all users (OWNER only)' })
    @ApiResponse({ status: 200, description: 'List of users' })
    async findAll() {
        return this.usersService.findAll();
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get user details by ID (OWNER only)' })
    @ApiResponse({ status: 200, description: 'User details' })
    @ApiResponse({ status: 404, description: 'User not found' })
    async findOne(@Param('id', ParseUUIDPipe) id: string) {
        const user = await this.usersService.findById(id);
        if (!user) {
            throw new NotFoundException(`User with ID "${id}" not found`);
        }
        delete (user as Partial<User>).passwordHash;
        return user;
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update user details / status (OWNER only)' })
    @ApiResponse({ status: 200, description: 'User updated successfully' })
    @ApiResponse({ status: 400, description: 'Cannot deactivate last active owner' })
    @ApiResponse({ status: 404, description: 'User not found' })
    async update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateUserDto,
        @CurrentUser() currentUser: User,
    ) {
        return this.usersService.update(id, dto, currentUser?.id);
    }

    @Patch(':id/password')
    @ApiOperation({ summary: 'Change user password (OWNER only)' })
    @ApiResponse({ status: 200, description: 'Password changed successfully' })
    @ApiResponse({ status: 404, description: 'User not found' })
    async changePassword(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: ChangePasswordDto,
    ) {
        return this.usersService.changePassword(id, dto.newPassword);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete user account (OWNER only)' })
    @ApiResponse({ status: 204, description: 'User deleted successfully' })
    @ApiResponse({ status: 400, description: 'Cannot delete self or last owner' })
    @ApiResponse({ status: 404, description: 'User not found' })
    async remove(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser() currentUser: User,
    ) {
        await this.usersService.remove(id, currentUser?.id);
    }
}
