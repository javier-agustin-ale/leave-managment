import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { HolidaysModule } from '../holidays/holidays.module.js';
import { LeaveRequestsController } from './leave-requests.controller.js';
import { LeaveRequestsService } from './leave-requests.service.js';

@Module({
  imports: [AuthModule, HolidaysModule],
  controllers: [LeaveRequestsController],
  providers: [LeaveRequestsService],
  exports: [LeaveRequestsService],
})
export class LeaveRequestsModule {}
