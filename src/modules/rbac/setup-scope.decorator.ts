import { SetMetadata } from '@nestjs/common';

export const SETUP_SCOPE_METADATA_KEY = 'setup:scope';

export type SetupScopeKind = 'masters' | 'rbac';

/** Which setup permission group applies (defaults to masters). */
export const SetupScope = (scope: SetupScopeKind) => SetMetadata(SETUP_SCOPE_METADATA_KEY, scope);
