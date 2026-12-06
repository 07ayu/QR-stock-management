import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AppService } from './app.service.js';
import { Public } from './common/decorators/public.decorator.js';
import { Roles } from './common/decorators/roles.decorator.js';
import { UserRole } from './common/enums.js';

@ApiTags('Health & Admin')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'API Health check' })
  @ApiResponse({ status: 200, description: 'Application is online' })
  getHello(): string {
    return this.appService.getHello();
  }

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'API & Database Health Check' })
  @ApiResponse({ status: 200, description: 'Application and Database are healthy' })
  @ApiResponse({ status: 503, description: 'Database unreachable' })
  async getHealth() {
    return this.appService.getHealth();
  }

  @ApiBearerAuth()
  @Get('admin/ping')
  @Roles(UserRole.OWNER)
  @ApiOperation({ summary: 'Protected health check requiring OWNER role' })
  @ApiResponse({ status: 200, description: 'Owner access confirmed' })
  @ApiResponse({ status: 403, description: 'Forbidden for non-owners' })
  getAdminPing(): { status: string; roleRequired: string } {
    return { status: 'ok', roleRequired: UserRole.OWNER };
  }
}

