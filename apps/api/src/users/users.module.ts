import { Module } from '@nestjs/common';
import { UserGroupsController, UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  controllers: [UsersController, UserGroupsController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
