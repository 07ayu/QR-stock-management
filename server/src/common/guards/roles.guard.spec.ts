import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard.js';
import { UserRole } from '../enums.js';

describe('RolesGuard', () => {
    let guard: RolesGuard;
    let reflector: Partial<Reflector>;

    beforeEach(() => {
        reflector = {
            getAllAndOverride: vi.fn(),
        };
        guard = new RolesGuard(reflector as Reflector);
    });

    function createMockContext(user?: any): ExecutionContext {
        return {
            getHandler: vi.fn(),
            getClass: vi.fn(),
            switchToHttp: vi.fn().mockReturnValue({
                getRequest: vi.fn().mockReturnValue({ user }),
            }),
        } as unknown as ExecutionContext;
    }

    it('should allow access if no roles are required', () => {
        (reflector.getAllAndOverride as any).mockReturnValue(undefined);
        const context = createMockContext({ role: UserRole.SALES_PERSON });

        expect(guard.canActivate(context)).toBe(true);
    });

    it('should allow OWNER access to OWNER-only endpoint', () => {
        (reflector.getAllAndOverride as any).mockReturnValue([UserRole.OWNER]);
        const context = createMockContext({ role: UserRole.OWNER });

        expect(guard.canActivate(context)).toBe(true);
    });

    it('should forbid SALES_PERSON from OWNER-only endpoint', () => {
        (reflector.getAllAndOverride as any).mockReturnValue([UserRole.OWNER]);
        const context = createMockContext({ role: UserRole.SALES_PERSON });

        expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should allow either role when both roles are specified', () => {
        (reflector.getAllAndOverride as any).mockReturnValue([
            UserRole.OWNER,
            UserRole.SALES_PERSON,
        ]);

        const ownerContext = createMockContext({ role: UserRole.OWNER });
        const salesContext = createMockContext({ role: UserRole.SALES_PERSON });

        expect(guard.canActivate(ownerContext)).toBe(true);
        expect(guard.canActivate(salesContext)).toBe(true);
    });

    it('should throw ForbiddenException if user context is missing', () => {
        (reflector.getAllAndOverride as any).mockReturnValue([UserRole.OWNER]);
        const context = createMockContext(undefined);

        expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });
});
