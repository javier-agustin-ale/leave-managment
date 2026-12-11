import { LeaveStatus, LeaveType } from '@prisma/client';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateLeaveRequestDto } from './create-leave-request.dto.js';
import { ReviewLeaveRequestDto } from './review-leave-request.dto.js';

describe('Leave request DTOs', () => {
  it('validates leave type and ISO date strings', () => {
    const dto = Object.assign(new CreateLeaveRequestDto(), {
      type: LeaveType.VACATION,
      startDate: '2026-03-09',
      endDate: '2026-03-13',
      startAfternoon: true,
      endMorning: false,
    });

    expect(validateSync(dto)).toHaveLength(0);
    expect(
      validateSync(
        Object.assign(new CreateLeaveRequestDto(), {
          type: 'INVALID',
          startDate: 'not-a-date',
          endDate: '2026-03-13',
        }),
      ),
    ).not.toHaveLength(0);
    expect(
      validateSync(
        Object.assign(new CreateLeaveRequestDto(), {
          type: LeaveType.VACATION,
          startDate: '2026-03-09',
          endDate: '2026-03-13',
          startAfternoon: 'true',
        }),
      ),
    ).not.toHaveLength(0);
  });

  it('does not allow creating legacy Personal requests', () => {
    const dto = Object.assign(new CreateLeaveRequestDto(), {
      type: LeaveType.PERSONAL,
      startDate: '2026-03-09',
      endDate: '2026-03-09',
    });

    expect(validateSync(dto)).not.toHaveLength(0);
  });

  it.each([
    LeaveType.CHILD_SICK,
    LeaveType.EDUCATIONAL_LEAVE,
    LeaveType.FAMILY_CARE,
  ])('accepts the new requestable leave type %s', (type) => {
    const dto = Object.assign(new CreateLeaveRequestDto(), {
      type,
      startDate: '2026-03-09',
      endDate: '2026-03-09',
    });

    expect(validateSync(dto)).toHaveLength(0);
  });

  it('only accepts approved or rejected reviews', () => {
    const dto = Object.assign(new ReviewLeaveRequestDto(), {
      status: LeaveStatus.APPROVED,
    });

    expect(validateSync(dto)).toHaveLength(0);
    expect(
      validateSync(
        Object.assign(new ReviewLeaveRequestDto(), {
          status: LeaveStatus.PENDING,
        }),
      ),
    ).not.toHaveLength(0);
  });
});
