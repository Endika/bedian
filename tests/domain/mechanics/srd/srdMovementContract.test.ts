import { srdMovement } from '../../../../src/domain/mechanics/srd/srdMovement';
import { describeMovementPolicy } from '../movementContract';

describeMovementPolicy('srdMovement', srdMovement);
