import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AnalyticsService } from './analytics.service.js';
import { DateRangePreset } from '../common/enums.js';
import { BadRequestException } from '@nestjs/common';

describe('AnalyticsService', () => {
    let service: AnalyticsService;
    let mockDataSource: { query: ReturnType<typeof vi.fn> };

    // Reference date: 2026-11-19 14:00:00 UTC = 2026-11-19 19:30:00 IST
    const fixedReferenceDate = new Date('2026-11-19T14:00:00.000Z');

    beforeEach(() => {
        mockDataSource = {
            query: vi.fn(),
        };
        service = new AnalyticsService(mockDataSource as any);
    });

    describe('resolveDateRange', () => {
        it('should default to LAST_30_DAYS when no preset is provided', () => {
            const result = service.resolveDateRange({}, fixedReferenceDate);
            expect(result.preset).toBe(DateRangePreset.LAST_30_DAYS);
            expect(result.timezone).toBe('Asia/Kolkata');
            expect(result.endUtc.toISOString()).toBe(new Date('2026-11-19T23:59:59.999+05:30').toISOString());
        });

        it('should calculate TODAY correctly in Asia/Kolkata', () => {
            const result = service.resolveDateRange({ range: DateRangePreset.TODAY }, fixedReferenceDate);
            expect(result.preset).toBe(DateRangePreset.TODAY);
            expect(result.startUtc.toISOString()).toBe(new Date('2026-11-19T00:00:00.000+05:30').toISOString());
            expect(result.endUtc.toISOString()).toBe(new Date('2026-11-19T23:59:59.999+05:30').toISOString());
        });

        it('should calculate YESTERDAY correctly in Asia/Kolkata', () => {
            const result = service.resolveDateRange({ range: DateRangePreset.YESTERDAY }, fixedReferenceDate);
            expect(result.preset).toBe(DateRangePreset.YESTERDAY);
            expect(result.startUtc.toISOString()).toBe(new Date('2026-11-18T00:00:00.000+05:30').toISOString());
            expect(result.endUtc.toISOString()).toBe(new Date('2026-11-18T23:59:59.999+05:30').toISOString());
        });

        it('should calculate LAST_7_DAYS correctly in Asia/Kolkata and cover exactly 7 calendar days', () => {
            const result = service.resolveDateRange({ range: DateRangePreset.LAST_7_DAYS }, fixedReferenceDate);
            expect(result.preset).toBe(DateRangePreset.LAST_7_DAYS);
            expect(result.startUtc.toISOString()).toBe(new Date('2026-11-13T00:00:00.000+05:30').toISOString());
            expect(result.endUtc.toISOString()).toBe(new Date('2026-11-19T23:59:59.999+05:30').toISOString());

            const durationDays = (result.endUtc.getTime() - result.startUtc.getTime() + 1) / (24 * 3600 * 1000);
            expect(durationDays).toBe(7);
        });

        it('should calculate LAST_30_DAYS correctly in Asia/Kolkata and cover exactly 30 calendar days', () => {
            const result = service.resolveDateRange({ range: DateRangePreset.LAST_30_DAYS }, fixedReferenceDate);
            expect(result.preset).toBe(DateRangePreset.LAST_30_DAYS);
            expect(result.startUtc.toISOString()).toBe(new Date('2026-10-21T00:00:00.000+05:30').toISOString());
            expect(result.endUtc.toISOString()).toBe(new Date('2026-11-19T23:59:59.999+05:30').toISOString());

            const durationDays = (result.endUtc.getTime() - result.startUtc.getTime() + 1) / (24 * 3600 * 1000);
            expect(durationDays).toBe(30);
        });

        it('should assign timestamps around 00:00:00 IST to the exact calendar day', () => {
            const today = service.resolveDateRange({ range: DateRangePreset.TODAY }, fixedReferenceDate);
            const yesterday = service.resolveDateRange({ range: DateRangePreset.YESTERDAY }, fixedReferenceDate);

            // 1 millisecond before midnight IST on Nov 19: 2026-11-18 23:59:59.999 IST = 2026-11-18 18:29:59.999 UTC
            const justBeforeMidnightIst = new Date('2026-11-18T18:29:59.999Z');
            // Exactly midnight IST on Nov 19: 2026-11-19 00:00:00.000 IST = 2026-11-18 18:30:00.000 UTC
            const exactMidnightIst = new Date('2026-11-18T18:30:00.000Z');
            // End of today IST on Nov 19: 2026-11-19 23:59:59.999 IST = 2026-11-19 18:29:59.999 UTC
            const endOfTodayIst = new Date('2026-11-19T18:29:59.999Z');
            // Start of tomorrow IST on Nov 20: 2026-11-20 00:00:00.000 IST = 2026-11-19 18:30:00.000 UTC
            const startOfTomorrowIst = new Date('2026-11-19T18:30:00.000Z');

            // Just before midnight belongs to YESTERDAY, NOT TODAY
            expect(justBeforeMidnightIst.getTime()).toBeLessThanOrEqual(yesterday.endUtc.getTime());
            expect(justBeforeMidnightIst.getTime()).toBeGreaterThanOrEqual(yesterday.startUtc.getTime());
            expect(justBeforeMidnightIst.getTime()).toBeLessThan(today.startUtc.getTime());

            // Exact midnight belongs to TODAY, NOT YESTERDAY
            expect(exactMidnightIst.getTime()).toBeGreaterThan(yesterday.endUtc.getTime());
            expect(exactMidnightIst.getTime()).toBeGreaterThanOrEqual(today.startUtc.getTime());
            expect(exactMidnightIst.getTime()).toBeLessThanOrEqual(today.endUtc.getTime());

            // End of today belongs to TODAY
            expect(endOfTodayIst.getTime()).toBeLessThanOrEqual(today.endUtc.getTime());

            // Start of tomorrow is excluded from TODAY
            expect(startOfTomorrowIst.getTime()).toBeGreaterThan(today.endUtc.getTime());
        });

        it('should calculate THIS_MONTH correctly in Asia/Kolkata', () => {
            const result = service.resolveDateRange({ range: DateRangePreset.THIS_MONTH }, fixedReferenceDate);
            expect(result.preset).toBe(DateRangePreset.THIS_MONTH);
            expect(result.startUtc.toISOString()).toBe(new Date('2026-11-01T00:00:00.000+05:30').toISOString());
            expect(result.endUtc.toISOString()).toBe(new Date('2026-11-19T23:59:59.999+05:30').toISOString());
        });

        it('should calculate PREVIOUS_MONTH correctly in Asia/Kolkata', () => {
            const result = service.resolveDateRange({ range: DateRangePreset.PREVIOUS_MONTH }, fixedReferenceDate);
            expect(result.preset).toBe(DateRangePreset.PREVIOUS_MONTH);
            expect(result.startUtc.toISOString()).toBe(new Date('2026-10-01T00:00:00.000+05:30').toISOString());
            expect(result.endUtc.toISOString()).toBe(new Date('2026-10-31T23:59:59.999+05:30').toISOString());
        });

        it('should support CUSTOM date range with YYYY-MM-DD bounds', () => {
            const result = service.resolveDateRange({
                range: DateRangePreset.CUSTOM,
                startDate: '2026-11-05',
                endDate: '2026-11-10',
            });
            expect(result.preset).toBe(DateRangePreset.CUSTOM);
            expect(result.startUtc.toISOString()).toBe(new Date('2026-11-05T00:00:00.000+05:30').toISOString());
            expect(result.endUtc.toISOString()).toBe(new Date('2026-11-10T23:59:59.999+05:30').toISOString());
        });

        it('should throw BadRequestException if startDate is missing for CUSTOM', () => {
            expect(() => {
                service.resolveDateRange({ range: DateRangePreset.CUSTOM, endDate: '2026-11-10' });
            }).toThrow(BadRequestException);
        });

        it('should throw BadRequestException if endDate is missing for CUSTOM', () => {
            expect(() => {
                service.resolveDateRange({ range: DateRangePreset.CUSTOM, startDate: '2026-11-01' });
            }).toThrow(BadRequestException);
        });

        it('should throw BadRequestException if startDate is after endDate', () => {
            expect(() => {
                service.resolveDateRange({
                    range: DateRangePreset.CUSTOM,
                    startDate: '2026-11-15',
                    endDate: '2026-11-10',
                });
            }).toThrow(BadRequestException);
        });

        it('should throw BadRequestException if date string is invalid', () => {
            expect(() => {
                service.resolveDateRange({
                    range: DateRangePreset.CUSTOM,
                    startDate: 'invalid-date',
                    endDate: '2026-11-10',
                });
            }).toThrow(BadRequestException);
        });

        it('should throw BadRequestException if date does not exist in calendar (e.g., 2026-02-31 or 2026-11-31)', () => {
            expect(() => {
                service.resolveDateRange({
                    range: DateRangePreset.CUSTOM,
                    startDate: '2026-02-31',
                    endDate: '2026-03-05',
                });
            }).toThrow(BadRequestException);

            expect(() => {
                service.resolveDateRange({
                    range: DateRangePreset.CUSTOM,
                    startDate: '2026-11-01',
                    endDate: '2026-11-31',
                });
            }).toThrow(BadRequestException);
        });

        it('should accept leap year 2024-02-29 and reject non-leap year 2025-02-29', () => {
            const validLeap = service.resolveDateRange({
                range: DateRangePreset.CUSTOM,
                startDate: '2024-02-29',
                endDate: '2024-03-01',
            });
            expect(validLeap.preset).toBe(DateRangePreset.CUSTOM);

            expect(() => {
                service.resolveDateRange({
                    range: DateRangePreset.CUSTOM,
                    startDate: '2025-02-29',
                    endDate: '2025-03-01',
                });
            }).toThrow(BadRequestException);
        });

        it('should handle January to previous year December in PREVIOUS_MONTH', () => {
            const janReference = new Date('2026-01-15T12:00:00.000Z');
            const res = service.resolveDateRange({ range: DateRangePreset.PREVIOUS_MONTH }, janReference);
            expect(res.preset).toBe(DateRangePreset.PREVIOUS_MONTH);
            expect(res.startUtc.toISOString()).toBe(new Date('2025-12-01T00:00:00.000+05:30').toISOString());
            expect(res.endUtc.toISOString()).toBe(new Date('2025-12-31T23:59:59.999+05:30').toISOString());
        });
    });

    describe('getOverview', () => {
        it('should return correct aggregated summary metrics', async () => {
            mockDataSource.query
                .mockResolvedValueOnce([{ totalRevenue: '12500.50', salesCount: '5' }])
                .mockResolvedValueOnce([{ unitsSold: '8', totalGrossProfit: '4200.25' }]);

            const res = await service.getOverview({ range: DateRangePreset.LAST_30_DAYS }, fixedReferenceDate);

            expect(res.summary.revenue).toBe('12500.50');
            expect(res.summary.grossProfit).toBe('4200.25');
            expect(res.summary.grossMargin).toBe(33.6); // (4200.25 / 12500.50) * 100
            expect(res.summary.unitsSold).toBe(8);
            expect(res.summary.salesCount).toBe(5);
            expect(res.summary.averageSaleValue).toBe('2500.10'); // 12500.50 / 5
        });

        it('should handle zero revenue and zero sales safely without NaN or Infinity', async () => {
            mockDataSource.query
                .mockResolvedValueOnce([{ totalRevenue: 0, salesCount: 0 }])
                .mockResolvedValueOnce([{ unitsSold: 0, totalGrossProfit: 0 }]);

            const res = await service.getOverview({ range: DateRangePreset.TODAY }, fixedReferenceDate);

            expect(res.summary.revenue).toBe('0.00');
            expect(res.summary.grossProfit).toBe('0.00');
            expect(res.summary.grossMargin).toBe(0);
            expect(Number.isNaN(res.summary.grossMargin)).toBe(false);
            expect(Number.isFinite(res.summary.grossMargin)).toBe(true);
            expect(res.summary.unitsSold).toBe(0);
            expect(res.summary.salesCount).toBe(0);
            expect(res.summary.averageSaleValue).toBe('0.00');
        });
    });

    describe('getSalesTrend', () => {
        it('should return sorted daily trend data points', async () => {
            mockDataSource.query.mockResolvedValueOnce([
                { date: '2026-11-18', revenue: '4000.00', salesCount: '2', unitsSold: '3', grossProfit: '1200.00' },
                { date: '2026-11-19', revenue: '6000.00', salesCount: '3', unitsSold: '5', grossProfit: '2100.00' },
            ]);

            const res = await service.getSalesTrend({ range: DateRangePreset.LAST_7_DAYS }, fixedReferenceDate);

            expect(res.trends).toHaveLength(2);
            expect(res.trends[0]).toEqual({
                date: '2026-11-18',
                revenue: '4000.00',
                grossProfit: '1200.00',
                unitsSold: 3,
                salesCount: 2,
            });
            expect(res.trends[1]).toEqual({
                date: '2026-11-19',
                revenue: '6000.00',
                grossProfit: '2100.00',
                unitsSold: 5,
                salesCount: 3,
            });
        });
    });

    describe('getCategoryPerformance', () => {
        it('should calculate revenue contribution percentages correctly', async () => {
            mockDataSource.query.mockResolvedValueOnce([
                { categoryName: 'Shirts', unitsSold: '10', revenue: '7500.00', grossProfit: '2500.00' },
                { categoryName: 'Trousers', unitsSold: '5', revenue: '2500.00', grossProfit: '800.00' },
            ]);

            const res = await service.getCategoryPerformance({ range: DateRangePreset.THIS_MONTH }, fixedReferenceDate);

            expect(res.categories).toHaveLength(2);
            expect(res.categories[0]).toEqual({
                categoryName: 'Shirts',
                unitsSold: 10,
                revenue: '7500.00',
                grossProfit: '2500.00',
                revenueContribution: 75.0, // 7500 / 10000 * 100
            });
            expect(res.categories[1]).toEqual({
                categoryName: 'Trousers',
                unitsSold: 5,
                revenue: '2500.00',
                grossProfit: '800.00',
                revenueContribution: 25.0, // 2500 / 10000 * 100
            });
        });

        it('should handle zero total category revenue safely', async () => {
            mockDataSource.query.mockResolvedValueOnce([]);

            const res = await service.getCategoryPerformance({ range: DateRangePreset.THIS_MONTH }, fixedReferenceDate);

            expect(res.categories).toHaveLength(0);
        });
    });

    describe('getSalespersonPerformance', () => {
        it('should return seller metrics correctly', async () => {
            mockDataSource.query.mockResolvedValueOnce([
                {
                    userId: 'user-uuid-1',
                    salespersonName: 'Ravi Kumar',
                    salesCount: '4',
                    revenue: '8000.00',
                    unitsSold: '6',
                    grossProfit: '2400.00',
                },
            ]);

            const res = await service.getSalespersonPerformance({ range: DateRangePreset.THIS_MONTH }, fixedReferenceDate);

            expect(res.salespeople).toHaveLength(1);
            expect(res.salespeople[0]).toEqual({
                userId: 'user-uuid-1',
                salespersonName: 'Ravi Kumar',
                salesCount: 4,
                unitsSold: 6,
                revenue: '8000.00',
                grossProfit: '2400.00',
            });
        });
    });
});
