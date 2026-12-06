import { Injectable, BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AnalyticsQueryDto } from './dto/analytics-query.dto.js';
import { DateRangePreset } from '../common/enums.js';

export interface DateRangeBoundary {
    preset: DateRangePreset;
    startDate: string; // ISO with timezone
    endDate: string; // ISO with timezone
    timezone: string;
    startUtc: Date;
    endUtc: Date;
}

export interface AnalyticsSummary {
    revenue: string;
    grossProfit: string;
    grossMargin: number; // percentage
    unitsSold: number;
    salesCount: number;
    averageSaleValue: string;
}

export interface SalesTrendPoint {
    date: string; // YYYY-MM-DD
    revenue: string;
    grossProfit: string;
    unitsSold: number;
    salesCount: number;
}

export interface CategoryPerformancePoint {
    categoryName: string;
    unitsSold: number;
    revenue: string;
    grossProfit: string;
    revenueContribution: number; // percentage
}

export interface SalespersonPerformancePoint {
    userId: string;
    salespersonName: string;
    salesCount: number;
    unitsSold: number;
    revenue: string;
    grossProfit: string;
}

@Injectable()
export class AnalyticsService {
    readonly timezone = 'Asia/Kolkata';

    constructor(private readonly dataSource: DataSource) {}

    /**
     * Resolves date boundaries in Asia/Kolkata timezone.
     */
    resolveDateRange(dto: AnalyticsQueryDto, referenceDate = new Date()): DateRangeBoundary {
        const preset = dto.range || DateRangePreset.LAST_30_DAYS;

        if (preset === DateRangePreset.CUSTOM || (dto.startDate && dto.endDate)) {
            if (!dto.startDate || !dto.endDate) {
                throw new BadRequestException('Both startDate and endDate are required for CUSTOM date range.');
            }

            const parseDateBoundary = (val: string, isEnd: boolean): Date => {
                const trimmed = val.trim();
                // If format is YYYY-MM-DD
                if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
                    const [yStr, mStr, dStr] = trimmed.split('-');
                    const y = parseInt(yStr, 10);
                    const m = parseInt(mStr, 10);
                    const d = parseInt(dStr, 10);

                    // Check valid calendar existence
                    const calCheck = new Date(Date.UTC(y, m - 1, d));
                    if (
                        calCheck.getUTCFullYear() !== y ||
                        calCheck.getUTCMonth() + 1 !== m ||
                        calCheck.getUTCDate() !== d
                    ) {
                        throw new BadRequestException(
                            `Invalid date string "${val}". Date does not exist in calendar.`,
                        );
                    }

                    const timePart = isEnd ? '23:59:59.999+05:30' : '00:00:00.000+05:30';
                    const dObj = new Date(`${trimmed}T${timePart}`);
                    if (isNaN(dObj.getTime())) {
                        throw new BadRequestException(`Invalid date string "${val}".`);
                    }
                    return dObj;
                }

                // If already ISO format
                const dObj = new Date(trimmed);
                if (isNaN(dObj.getTime())) {
                    throw new BadRequestException(`Invalid date string "${val}".`);
                }
                return dObj;
            };

            const startUtc = parseDateBoundary(dto.startDate, false);
            const endUtc = parseDateBoundary(dto.endDate, true);

            if (startUtc > endUtc) {
                throw new BadRequestException('startDate cannot be after endDate.');
            }

            return {
                preset: DateRangePreset.CUSTOM,
                startDate: startUtc.toISOString(),
                endDate: endUtc.toISOString(),
                timezone: this.timezone,
                startUtc,
                endUtc,
            };
        }

        // Helper to extract calendar components in Asia/Kolkata (IST: UTC+05:30)
        const kolkataParts = (d: Date) => {
            const formatter = new Intl.DateTimeFormat('en-US', {
                timeZone: this.timezone,
                year: 'numeric',
                month: 'numeric',
                day: 'numeric',
                hour: 'numeric',
                minute: 'numeric',
                second: 'numeric',
                hour12: false,
            });
            const parts = formatter.formatToParts(d);
            const map: Record<string, number> = {};
            for (const p of parts) {
                if (p.type !== 'literal') {
                    map[p.type] = parseInt(p.value, 10);
                }
            }
            return {
                year: map.year,
                month: map.month,
                day: map.day,
            };
        };

        const pad = (n: number) => String(n).padStart(2, '0');
        const makeIstInstant = (y: number, m: number, d: number, timeStr: string) => {
            return new Date(`${y}-${pad(m)}-${pad(d)}T${timeStr}+05:30`);
        };

        const { year, month, day } = kolkataParts(referenceDate);

        let startUtc: Date;
        let endUtc: Date;

        switch (preset) {
            case DateRangePreset.TODAY: {
                startUtc = makeIstInstant(year, month, day, '00:00:00.000');
                endUtc = makeIstInstant(year, month, day, '23:59:59.999');
                break;
            }
            case DateRangePreset.YESTERDAY: {
                const prev = new Date(Date.UTC(year, month - 1, day - 1));
                startUtc = makeIstInstant(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate(), '00:00:00.000');
                endUtc = makeIstInstant(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate(), '23:59:59.999');
                break;
            }
            case DateRangePreset.LAST_7_DAYS: {
                const start7 = new Date(Date.UTC(year, month - 1, day - 6));
                startUtc = makeIstInstant(start7.getUTCFullYear(), start7.getUTCMonth() + 1, start7.getUTCDate(), '00:00:00.000');
                endUtc = makeIstInstant(year, month, day, '23:59:59.999');
                break;
            }
            case DateRangePreset.THIS_MONTH: {
                startUtc = makeIstInstant(year, month, 1, '00:00:00.000');
                endUtc = makeIstInstant(year, month, day, '23:59:59.999');
                break;
            }
            case DateRangePreset.PREVIOUS_MONTH: {
                const prevM = month === 1 ? 12 : month - 1;
                const prevY = month === 1 ? year - 1 : year;
                const lastDayOfPrevMonth = new Date(Date.UTC(prevY, prevM, 0)).getUTCDate();
                startUtc = makeIstInstant(prevY, prevM, 1, '00:00:00.000');
                endUtc = makeIstInstant(prevY, prevM, lastDayOfPrevMonth, '23:59:59.999');
                break;
            }
            case DateRangePreset.LAST_30_DAYS:
            default: {
                const start30 = new Date(Date.UTC(year, month - 1, day - 29));
                startUtc = makeIstInstant(start30.getUTCFullYear(), start30.getUTCMonth() + 1, start30.getUTCDate(), '00:00:00.000');
                endUtc = makeIstInstant(year, month, day, '23:59:59.999');
                break;
            }
        }

        return {
            preset,
            startDate: startUtc.toISOString(),
            endDate: endUtc.toISOString(),
            timezone: this.timezone,
            startUtc,
            endUtc,
        };
    }

    /**
     * OWNER Overview: Revenue, Gross Profit, Gross Margin, Units Sold, Sales Count, Average Sale Value.
     */
    async getOverview(dto: AnalyticsQueryDto, refDate = new Date()): Promise<{ dateRange: DateRangeBoundary; summary: AnalyticsSummary }> {
        const dateRange = this.resolveDateRange(dto, refDate);

        // 1. Aggregate Sales level metrics (Revenue after discounts, Sales count)
        const salesAgg = await this.dataSource.query(
            `
            SELECT
                COALESCE(SUM(s.total_amount), 0) AS "totalRevenue",
                COUNT(s.id) AS "salesCount"
            FROM sales s
            WHERE s.sold_at >= $1 AND s.sold_at <= $2
            `,
            [dateRange.startUtc, dateRange.endUtc],
        );

        // 2. Aggregate SaleItems level metrics (Units sold, Gross profit with allocated discounts)
        const itemsAgg = await this.dataSource.query(
            `
            SELECT
                COUNT(si.id) AS "unitsSold",
                COALESCE(SUM(si.gross_profit_snapshot), 0) AS "totalGrossProfit"
            FROM sale_items si
            INNER JOIN sales s ON s.id = si.sale_id
            WHERE s.sold_at >= $1 AND s.sold_at <= $2
            `,
            [dateRange.startUtc, dateRange.endUtc],
        );

        const revenueNum = Number(salesAgg[0]?.totalRevenue || 0);
        const grossProfitNum = Number(itemsAgg[0]?.totalGrossProfit || 0);
        const salesCount = parseInt(salesAgg[0]?.salesCount || '0', 10);
        const unitsSold = parseInt(itemsAgg[0]?.unitsSold || '0', 10);

        // Gross Margin = (Gross Profit / Revenue) * 100 (Safe division against 0 revenue)
        const grossMargin = revenueNum > 0 ? Number(((grossProfitNum / revenueNum) * 100).toFixed(2)) : 0;

        // Average Sale Value = Revenue / Sales Count (Safe division against 0 sales)
        const avgSaleValue = salesCount > 0 ? (revenueNum / salesCount).toFixed(2) : '0.00';

        return {
            dateRange,
            summary: {
                revenue: revenueNum.toFixed(2),
                grossProfit: grossProfitNum.toFixed(2),
                grossMargin,
                unitsSold,
                salesCount,
                averageSaleValue: avgSaleValue,
            },
        };
    }

    /**
     * Daily Sales & Profit Trend over the selected interval in Asia/Kolkata timezone.
     */
    async getSalesTrend(dto: AnalyticsQueryDto, refDate = new Date()): Promise<{ dateRange: DateRangeBoundary; trends: SalesTrendPoint[] }> {
        const dateRange = this.resolveDateRange(dto, refDate);

        const rows = await this.dataSource.query(
            `
            SELECT
                daily_sales.date,
                daily_sales.revenue,
                daily_sales.sales_count AS "salesCount",
                COALESCE(daily_items.units_sold, 0) AS "unitsSold",
                COALESCE(daily_items.gross_profit, 0) AS "grossProfit"
            FROM (
                SELECT
                    TO_CHAR(s.sold_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS "date",
                    COALESCE(SUM(s.total_amount), 0) AS "revenue",
                    COUNT(s.id) AS "sales_count"
                FROM sales s
                WHERE s.sold_at >= $1 AND s.sold_at <= $2
                GROUP BY TO_CHAR(s.sold_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')
            ) daily_sales
            LEFT JOIN (
                SELECT
                    TO_CHAR(s.sold_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS "date",
                    COUNT(si.id) AS "units_sold",
                    COALESCE(SUM(si.gross_profit_snapshot), 0) AS "gross_profit"
                FROM sale_items si
                INNER JOIN sales s ON s.id = si.sale_id
                WHERE s.sold_at >= $1 AND s.sold_at <= $2
                GROUP BY TO_CHAR(s.sold_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')
            ) daily_items ON daily_items.date = daily_sales.date
            ORDER BY daily_sales.date ASC
            `,
            [dateRange.startUtc, dateRange.endUtc],
        );

        const trends: SalesTrendPoint[] = rows.map((r: any) => ({
            date: r.date,
            revenue: Number(r.revenue).toFixed(2),
            grossProfit: Number(r.grossProfit).toFixed(2),
            unitsSold: parseInt(r.unitsSold || '0', 10),
            salesCount: parseInt(r.salesCount || '0', 10),
        }));

        return {
            dateRange,
            trends,
        };
    }

    /**
     * Category performance ranked by revenue contribution.
     * Uses persisted categoryNameSnapshot for immutable historical reporting.
     */
    async getCategoryPerformance(dto: AnalyticsQueryDto, refDate = new Date()): Promise<{ dateRange: DateRangeBoundary; categories: CategoryPerformancePoint[] }> {
        const dateRange = this.resolveDateRange(dto, refDate);

        // Fetch category breakdown
        const rows = await this.dataSource.query(
            `
            SELECT
                COALESCE(si.category_name_snapshot, 'Uncategorized') AS "categoryName",
                COUNT(si.id) AS "unitsSold",
                COALESCE(SUM(si.sale_price - si.allocated_discount), 0) AS "revenue",
                COALESCE(SUM(si.gross_profit_snapshot), 0) AS "grossProfit"
            FROM sale_items si
            INNER JOIN sales s ON s.id = si.sale_id
            WHERE s.sold_at >= $1 AND s.sold_at <= $2
            GROUP BY COALESCE(si.category_name_snapshot, 'Uncategorized')
            ORDER BY "revenue" DESC
            `,
            [dateRange.startUtc, dateRange.endUtc],
        );

        const totalRevenue = rows.reduce((sum: number, r: any) => sum + Number(r.revenue || 0), 0);

        const categories: CategoryPerformancePoint[] = rows.map((r: any) => {
            const catRevenue = Number(r.revenue || 0);
            const contribution = totalRevenue > 0 ? Number(((catRevenue / totalRevenue) * 100).toFixed(2)) : 0;

            return {
                categoryName: r.categoryName,
                unitsSold: parseInt(r.unitsSold || '0', 10),
                revenue: catRevenue.toFixed(2),
                grossProfit: Number(r.grossProfit || 0).toFixed(2),
                revenueContribution: contribution,
            };
        });

        return {
            dateRange,
            categories,
        };
    }

    /**
     * Salesperson performance breakdown.
     * Tracks completed transactions, units sold, net revenue, and gross profit per staff member.
     */
    async getSalespersonPerformance(dto: AnalyticsQueryDto, refDate = new Date()): Promise<{ dateRange: DateRangeBoundary; salespeople: SalespersonPerformancePoint[] }> {
        const dateRange = this.resolveDateRange(dto, refDate);

        const rows = await this.dataSource.query(
            `
            SELECT
                u.id AS "userId",
                COALESCE(u.full_name, u.email, 'Unknown Staff') AS "salespersonName",
                daily_seller.sales_count AS "salesCount",
                daily_seller.revenue AS "revenue",
                COALESCE(seller_items.units_sold, 0) AS "unitsSold",
                COALESCE(seller_items.gross_profit, 0) AS "grossProfit"
            FROM (
                SELECT
                    s.sold_by_user_id,
                    COUNT(s.id) AS "sales_count",
                    COALESCE(SUM(s.total_amount), 0) AS "revenue"
                FROM sales s
                WHERE s.sold_at >= $1 AND s.sold_at <= $2
                GROUP BY s.sold_by_user_id
            ) daily_seller
            INNER JOIN users u ON u.id = daily_seller.sold_by_user_id
            LEFT JOIN (
                SELECT
                    s.sold_by_user_id,
                    COUNT(si.id) AS "units_sold",
                    COALESCE(SUM(si.gross_profit_snapshot), 0) AS "gross_profit"
                FROM sale_items si
                INNER JOIN sales s ON s.id = si.sale_id
                WHERE s.sold_at >= $1 AND s.sold_at <= $2
                GROUP BY s.sold_by_user_id
            ) seller_items ON seller_items.sold_by_user_id = daily_seller.sold_by_user_id
            ORDER BY daily_seller.revenue DESC
            `,
            [dateRange.startUtc, dateRange.endUtc],
        );

        const salespeople: SalespersonPerformancePoint[] = rows.map((r: any) => ({
            userId: r.userId,
            salespersonName: r.salespersonName,
            salesCount: parseInt(r.salesCount || '0', 10),
            unitsSold: parseInt(r.unitsSold || '0', 10),
            revenue: Number(r.revenue || 0).toFixed(2),
            grossProfit: Number(r.grossProfit || 0).toFixed(2),
        }));

        return {
            dateRange,
            salespeople,
        };
    }
}
