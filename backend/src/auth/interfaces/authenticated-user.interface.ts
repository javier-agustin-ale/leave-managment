import { Role } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  companyId: string;
  email: string;
  role: Role;
  teamLeaderId: string | null;
  mustChangePassword: boolean;
}

export interface AuthenticatedUserProfile extends AuthenticatedUser {
  fullName: string;
  annualVacationAllowance: number;
}
