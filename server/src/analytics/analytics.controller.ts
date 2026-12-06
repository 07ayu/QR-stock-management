import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service.js';
import { AnalyticsQueryDto } from './dto/analytics-query.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRole } from '../common/enums.js';

@ApiTags('analytics')
@ApiBearerAuth('JWT-auth')
@Controller('analytics')
@Roles(UserRole.OWNER)
export class AnalyticsController {
    constructor(private readonly analyticsService: AnalyticsService) {}

    @Get('overview')
    @ApiOperation({ summary: 'Get store-wide revenue, profit, margin, and volume KPI summary (OWNER only)' })
    @ApiResponse({ status: 200, description: 'Aggregated overview metrics' })
    @ApiResponse({ status: 403, description: 'Forbidden - OWNER role required' })
    async getOverview(@Query() query: AnalyticsQueryDto) {
        return this.analyticsService.getOverview(query);
    }

    @Get('sales-trend')
    @ApiOperation({ summary: 'Get daily revenue, profit, and volume trend (OWNER only)' })
    @ApiResponse({ status: 200, description: 'Daily sales trend points' })
    @ApiResponse({ status: 403, description: 'Forbidden - OWNER role required' })
    async getSalesTrend(@Query() query: AnalyticsQueryDto) {
        return this.analyticsService.getSalesTrend(query);
    }

    @Get('category-performance')
    @ApiOperation({ summary: 'Get performance breakdown by category (OWNER only)' })
    @ApiResponse({ status: 200, description: 'Category performance breakdown' })
    @ApiResponse({ status: 403, description: 'Forbidden - OWNER role required' })
    async getCategoryPerformance(@Query() query: AnalyticsQueryDto) {
        return this.analyticsService.getCategoryPerformance(query);
    }

    @Get('salesperson-performance')
    @ApiOperation({ summary: 'Get performance breakdown by salesperson (OWNER only)' })
    @ApiResponse({ status: 200, description: 'Salesperson performance breakdown' })
    @ApiResponse({ status: 403, description: 'Forbidden - OWNER role required' })
    async getSalespersonPerformance(@Query() query: AnalyticsQueryDto) {
        return this.analyticsService.getSalespersonPerformance(query);
    }
}
