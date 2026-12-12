import type { LeaveType } from '@prisma/client';

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  VACATION: 'Vacation',
  SICK: 'Sick leave',
  PERSONAL: 'Personal day',
  CHILD_SICK: 'Child sick leave',
  EDUCATIONAL_LEAVE: 'Educational leave',
  FAMILY_CARE: 'Family care',
};
