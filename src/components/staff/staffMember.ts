import { Staff as StaffMemberType } from '../../types';

interface StaffMember extends StaffMemberType {
  performance?: {
    totalHandled: number;
    completed: number;
    active: number;
  };
}

export type { StaffMember };
