import { describe, expect, test } from 'vitest';
import {
  decisionErrorMessage,
  proposalErrorMessage,
} from '../../../src/application/ai/copilotMessages';
import { gmErrorMessage } from '../../../src/application/ai/gmMessages';

describe('the messages of the copilot', () => {
  test('a proposal that is gone is told as such, and any other failure as the narrator does', () => {
    expect(decisionErrorMessage('not_found')).toMatch(/ya no está pendiente/);
    expect(decisionErrorMessage('invalid_request')).toBe(decisionErrorMessage('not_found'));
    expect(decisionErrorMessage('network')).toBe(gmErrorMessage('network'));
    expect(decisionErrorMessage('unavailable')).toBe(gmErrorMessage('unavailable'));
  });

  test('a proposal that could not be written is told as the narrator does', () => {
    expect(proposalErrorMessage('out_of_budget')).toBe(gmErrorMessage('out_of_budget'));
    expect(proposalErrorMessage('not_found')).toBe(gmErrorMessage('not_found'));
  });
});
