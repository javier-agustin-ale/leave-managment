import { Module } from '@nestjs/common';
import { LeaveRequestsService } from './leave-requests.service.js';

@Module({
  providers: [LeaveRequestsService],
  exports: [LeaveRequestsService],
})
export class LeaveRequestsModule {}
