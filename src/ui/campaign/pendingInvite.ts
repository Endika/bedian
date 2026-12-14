import { createPendingInvite } from '../../application/campaign/pendingInvite';
import { sessionStorageOrNull } from '../../application/shared/storage';

/** The invitation the person is following while they sign in. */
export const pendingInvite = createPendingInvite(sessionStorageOrNull());
