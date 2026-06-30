import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SETUP_SCOPE_METADATA_KEY, SetupScopeKind } from './setup-scope.decorator';
import { UserPermissionsService } from './user-permissions.service';

type JwtUser = { userId: number; email: string };

@Injectable()
export class OrgSetupGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly userPermissions: UserPermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const scope =
      this.reflector.getAllAndOverride<SetupScopeKind | undefined>(SETUP_SCOPE_METADATA_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'masters';

    const req = context.switchToHttp().getRequest<{ user?: JwtUser; method?: string }>();
    const user = req.user;
    if (user?.userId == null) {
      throw new UnauthorizedException();
    }

    const prefix = scope === 'rbac' ? 'setup.rbac' : 'setup.masters';
    const isRead = req.method === 'GET';
    const required = isRead ? `${prefix}.view` : `${prefix}.manage`;

    const granted = await this.userPermissions.getPermissionCodesForUser(user.userId);
    if (granted.has(required)) {
      return true;
    }
    if (isRead && granted.has(`${prefix}.manage`)) {
      return true;
    }

    throw new ForbiddenException('Missing required permission for this action');
  }
}
