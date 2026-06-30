import { Global, Module } from '@nestjs/common';
import { UserPermissionsService } from './user-permissions.service';
import { PermissionsGuard } from './permissions.guard';
import { OrgSetupGuard } from './org-setup.guard';

@Global()
@Module({
  providers: [UserPermissionsService, PermissionsGuard, OrgSetupGuard],
  exports: [UserPermissionsService, PermissionsGuard, OrgSetupGuard],
})
export class RbacModule {}
