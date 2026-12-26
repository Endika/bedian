import { createPendingInvite } from '../../application/campaign/pendingInvite';
import { sessionStorageOrNull } from '../../application/shared/storage';

export const pendingInvite = createPendingInvite(sessionStorageOrNull());
